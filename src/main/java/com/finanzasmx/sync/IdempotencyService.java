package com.finanzasmx.sync;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class IdempotencyService {

    private final IdempotencyRecordRepository idempotencyRecordRepository;

    private static final int EXPIRATION_HOURS = 24;

    @Transactional(readOnly = true)
    public Optional<IdempotencyRecordEntity> findValidRecord(UUID idempotencyKey, String userId) {
        if (idempotencyKey == null) {
            return Optional.empty();
        }
        return idempotencyRecordRepository.findByIdempotencyKeyAndUserId(idempotencyKey, userId)
            .filter(record -> record.getExpiresAt().isAfter(OffsetDateTime.now()));
    }

    @Transactional
    public IdempotencyRecordEntity saveRecord(UUID idempotencyKey, String userId, String endpoint,
                                             int responseStatus, String responseBody) {
        IdempotencyRecordEntity record = IdempotencyRecordEntity.builder()
            .idempotencyKey(idempotencyKey)
            .userId(userId)
            .endpoint(endpoint)
            .responseStatus(responseStatus)
            .responseBody(responseBody)
            .createdAt(OffsetDateTime.now())
            .expiresAt(OffsetDateTime.now().plusHours(EXPIRATION_HOURS))
            .build();

        return idempotencyRecordRepository.save(record);
    }
}
