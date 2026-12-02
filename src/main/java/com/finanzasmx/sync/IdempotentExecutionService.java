package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.MapperFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.finanzasmx.auth.SecurityUtils;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.IdempotencyConflictException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

@Service
public class IdempotentExecutionService {

    private final IdempotencyRecordRepository repository;
    private final ObjectMapper responseMapper;
    private final ObjectMapper canonicalMapper;
    private final TransactionTemplate readTxTemplate;
    private final TransactionTemplate writeTxTemplate;

    public IdempotentExecutionService(IdempotencyRecordRepository repository,
                                      ObjectMapper objectMapper,
                                      PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.responseMapper = objectMapper;
        this.canonicalMapper = JsonMapper.builder()
            .configure(MapperFeature.SORT_PROPERTIES_ALPHABETICALLY, true)
            .configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true)
            .configure(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS, false)
            .findAndAddModules()
            .build();

        this.readTxTemplate = new TransactionTemplate(transactionManager);
        this.readTxTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.readTxTemplate.setReadOnly(true);

        this.writeTxTemplate = new TransactionTemplate(transactionManager);
        this.writeTxTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.writeTxTemplate.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public String computeRequestHash(Object... canonicalParts) {
        try {
            String json = canonicalMapper.writeValueAsString(canonicalParts);
            return SecurityUtils.sha256Hex(json);
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo canonizar la petición para idempotencia", e);
        }
    }

    public UUID parseIdempotencyKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            throw new BusinessException("La cabecera Idempotency-Key es obligatoria", HttpStatus.BAD_REQUEST, "FIN_IDEMP_MISSING");
        }
        try {
            return UUID.fromString(rawKey.trim());
        } catch (IllegalArgumentException e) {
            throw new BusinessException("La cabecera Idempotency-Key debe ser un UUID válido", HttpStatus.BAD_REQUEST, "FIN_IDEMP_INVALID");
        }
    }

    public <T> ResponseEntity<?> executeHttp(String userId, String endpoint, UUID idempotencyKey,
                                             String requestHash, HttpStatus successStatus, Supplier<T> action) {
        ExecutionResult<T> result = executeInternal(userId, endpoint, idempotencyKey, requestHash, successStatus.value(), action, true);
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(result.statusCode())
            .contentType(MediaType.APPLICATION_JSON);
        if (result.replayed()) {
            builder.header("X-Idempotency-Replayed", "true");
        }
        return builder.body(result.jsonBody());
    }

    public <T> ExecutionResult<T> executeDomain(String userId, String endpoint, UUID idempotencyKey,
                                                String requestHash, int successStatus, Supplier<T> action) {
        return executeInternal(userId, endpoint, idempotencyKey, requestHash, successStatus, action, true);
    }

    private <T> ExecutionResult<T> executeInternal(String userId, String endpoint, UUID idempotencyKey,
                                                   String requestHash, int successStatus,
                                                   Supplier<T> action, boolean allowRetryAfterRollback) {
        if (idempotencyKey == null) {
            throw new BusinessException("La cabecera Idempotency-Key es obligatoria", HttpStatus.BAD_REQUEST, "FIN_IDEMP_MISSING");
        }

        // 1. Verificación rápida de respuesta previamente completada y vigente
        Optional<IdempotencyRecordEntity> preExisting = readTxTemplate.execute(
            status -> repository.findByUserIdAndEndpointAndIdempotencyKey(userId, endpoint, idempotencyKey)
        );
        if (preExisting.isPresent() && isNotExpired(preExisting.get())) {
            IdempotencyRecordEntity existing = preExisting.get();
            if ("COMPLETED".equals(existing.getStatus())) {
                verifyMatchingPayload(existing, requestHash);
                return new ExecutionResult<>(existing.getResponseStatus(), existing.getResponseBody(), null, true);
            }
        }

        // 2. Transacción atómica única: barrera IN_PROGRESS + acción financiera + guardado COMPLETED
        return writeTxTemplate.execute(txStatus -> {
            OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);

            Optional<IdempotencyRecordEntity> lockedCheck = repository
                .findByUserIdAndEndpointAndIdempotencyKey(userId, endpoint, idempotencyKey);
            if (lockedCheck.isPresent()) {
                IdempotencyRecordEntity existing = lockedCheck.get();
                if (!isNotExpired(existing)) {
                    repository.delete(existing);
                    repository.flush();
                } else if ("COMPLETED".equals(existing.getStatus())) {
                    verifyMatchingPayload(existing, requestHash);
                    return new ExecutionResult<>(existing.getResponseStatus(), existing.getResponseBody(), null, true);
                } else {
                    throw new IdempotencyConflictException(
                        "Existe una operación concurrente en curso para la misma Idempotency-Key",
                        "FIN_IDEMP_IN_PROGRESS"
                    );
                }
            }

            IdempotencyRecordEntity barrier = IdempotencyRecordEntity.builder()
                .userId(userId)
                .endpoint(endpoint)
                .idempotencyKey(idempotencyKey)
                .requestHash(requestHash)
                .status("IN_PROGRESS")
                .responseStatus(0)
                .responseBody("")
                .createdAt(now)
                .expiresAt(now.plusHours(IdempotencyService.EXPIRATION_HOURS))
                .build();

            try {
                repository.saveAndFlush(barrier);
            } catch (DataIntegrityViolationException raceEx) {
                txStatus.setRollbackOnly();
                return awaitWinnerAndReplay(userId, endpoint, idempotencyKey, requestHash, successStatus, action, allowRetryAfterRollback);
            }

            T domainResponse = action.get();
            String jsonBody = serializeJson(domainResponse);

            barrier.setStatus("COMPLETED");
            barrier.setResponseStatus(successStatus);
            barrier.setResponseBody(jsonBody);
            barrier.setExpiresAt(OffsetDateTime.now(ZoneOffset.UTC).plusHours(IdempotencyService.EXPIRATION_HOURS));
            repository.saveAndFlush(barrier);

            return new ExecutionResult<>(successStatus, jsonBody, domainResponse, false);
        });
    }

    private <T> ExecutionResult<T> awaitWinnerAndReplay(String userId, String endpoint, UUID idempotencyKey,
                                                        String requestHash, int successStatus,
                                                        Supplier<T> action, boolean allowRetryAfterRollback) {
        // Otro hilo insertó primero la PK (userId, endpoint, idempotencyKey); esperar brevemente su commit
        for (int attempt = 0; attempt < 20; attempt++) {
            Optional<IdempotencyRecordEntity> afterRace = readTxTemplate.execute(
                status -> repository.findByUserIdAndEndpointAndIdempotencyKey(userId, endpoint, idempotencyKey)
            );
            if (afterRace.isPresent()) {
                IdempotencyRecordEntity existing = afterRace.get();
                if ("COMPLETED".equals(existing.getStatus()) && isNotExpired(existing)) {
                    verifyMatchingPayload(existing, requestHash);
                    return new ExecutionResult<>(existing.getResponseStatus(), existing.getResponseBody(), null, true);
                }
            } else if (allowRetryAfterRollback) {
                // El hilo ganador hizo rollback; reintentar exactamente una vez
                return executeInternal(userId, endpoint, idempotencyKey, requestHash, successStatus, action, false);
            }
            sleepQuietly(25);
        }
        throw new IdempotencyConflictException(
            "Operación concurrente en progreso para esta Idempotency-Key; reintente en unos momentos",
            "FIN_IDEMP_IN_PROGRESS"
        );
    }

    private void verifyMatchingPayload(IdempotencyRecordEntity existing, String incomingHash) {
        if (!existing.getRequestHash().equals(incomingHash)) {
            throw new IdempotencyConflictException(
                "La cabecera Idempotency-Key ya fue utilizada con un contenido de petición diferente",
                "FIN_IDEMP_PAYLOAD_MISMATCH"
            );
        }
    }

    private boolean isNotExpired(IdempotencyRecordEntity record) {
        return record.getExpiresAt() != null && record.getExpiresAt().isAfter(OffsetDateTime.now(ZoneOffset.UTC));
    }

    private String serializeJson(Object value) {
        try {
            return responseMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Error serializando respuesta idempotente", e);
        }
    }

    private void sleepQuietly(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }

    public record ExecutionResult<T>(
        int statusCode,
        String jsonBody,
        T domainResult,
        boolean replayed
    ) {}
}
