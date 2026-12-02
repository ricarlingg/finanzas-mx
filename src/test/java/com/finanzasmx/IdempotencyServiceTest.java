package com.finanzasmx;

import com.finanzasmx.sync.IdempotencyRecordEntity;
import com.finanzasmx.sync.IdempotencyRecordRepository;
import com.finanzasmx.sync.IdempotencyService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class IdempotencyServiceTest {

    @Mock
    private IdempotencyRecordRepository idempotencyRecordRepository;

    private IdempotencyService idempotencyService;

    private final String userId = "usr_test_001";
    private final UUID idempotencyKey = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        idempotencyService = new IdempotencyService(idempotencyRecordRepository);
    }

    @Test
    @DisplayName("Recupera registro de idempotencia válido si no ha expirado")
    void testFindValidRecordWhenNotExpired() {
        IdempotencyRecordEntity record = IdempotencyRecordEntity.builder()
            .idempotencyKey(idempotencyKey)
            .userId(userId)
            .endpoint("/api/v1/expenses")
            .responseStatus(201)
            .responseBody("{\"id\":\"tx_01\",\"status\":\"completed\"}")
            .createdAt(OffsetDateTime.now())
            .expiresAt(OffsetDateTime.now().plusHours(24))
            .build();

        when(idempotencyRecordRepository.findByUserIdAndEndpointAndIdempotencyKey(userId, "/api/v1/expenses", idempotencyKey))
            .thenReturn(Optional.of(record));

        Optional<IdempotencyRecordEntity> result = idempotencyService.findValidRecord(userId, "/api/v1/expenses", idempotencyKey);

        assertThat(result).isPresent();
        assertThat(result.get().getResponseStatus()).isEqualTo(201);
        assertThat(result.get().getResponseBody()).contains("tx_01");
    }

    @Test
    @DisplayName("Ignora registro de idempotencia si ya expiró (más de 24 horas)")
    void testFindValidRecordIgnoresExpired() {
        IdempotencyRecordEntity expiredRecord = IdempotencyRecordEntity.builder()
            .idempotencyKey(idempotencyKey)
            .userId(userId)
            .endpoint("/api/v1/expenses")
            .responseStatus(201)
            .responseBody("{\"id\":\"tx_expired\"}")
            .createdAt(OffsetDateTime.now().minusHours(25))
            .expiresAt(OffsetDateTime.now().minusHours(1))
            .build();

        when(idempotencyRecordRepository.findByUserIdAndEndpointAndIdempotencyKey(userId, "/api/v1/expenses", idempotencyKey))
            .thenReturn(Optional.of(expiredRecord));

        Optional<IdempotencyRecordEntity> result = idempotencyService.findValidRecord(userId, "/api/v1/expenses", idempotencyKey);

        assertThat(result).isEmpty();
    }

    @Test
    @DisplayName("Guarda un nuevo registro de idempotencia con expiración a 24 horas y request_hash")
    void testSaveRecordWith24HoursExpiration() {
        when(idempotencyRecordRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        IdempotencyRecordEntity saved = idempotencyService.saveRecord(
            userId,
            "/api/v1/expenses",
            idempotencyKey,
            "hash_abc123",
            201,
            "{\"status\":\"created\"}"
        );

        assertThat(saved.getIdempotencyKey()).isEqualTo(idempotencyKey);
        assertThat(saved.getUserId()).isEqualTo(userId);
        assertThat(saved.getRequestHash()).isEqualTo("hash_abc123");
        assertThat(saved.getResponseStatus()).isEqualTo(201);
        assertThat(saved.getExpiresAt()).isAfter(OffsetDateTime.now().plusHours(23));
        verify(idempotencyRecordRepository).save(any());
    }
}
