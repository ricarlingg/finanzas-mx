package com.finanzasmx.sync;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class IdempotencyService {

    private final IdempotencyRecordRepository idempotencyRecordRepository;

    public static final int EXPIRATION_HOURS = 24;

    @Transactional(readOnly = true)
    public Optional<IdempotencyRecordEntity> findValidRecord(String userId, String endpoint, UUID idempotencyKey) {
        if (idempotencyKey == null || userId == null || endpoint == null) {
            return Optional.empty();
        }
        return idempotencyRecordRepository.findByUserIdAndEndpointAndIdempotencyKey(userId, endpoint, idempotencyKey)
            .filter(record -> record.getExpiresAt().isAfter(OffsetDateTime.now(ZoneOffset.UTC)));
    }

    @Transactional
    public IdempotencyRecordEntity saveRecord(String userId, String endpoint, UUID idempotencyKey,
                                              String requestHash, int responseStatus, String responseBody) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        IdempotencyRecordEntity record = IdempotencyRecordEntity.builder()
            .userId(userId)
            .endpoint(endpoint)
            .idempotencyKey(idempotencyKey)
            .requestHash(requestHash)
            .status("COMPLETED")
            .responseStatus(responseStatus)
            .responseBody(responseBody)
            .createdAt(now)
            .expiresAt(now.plusHours(EXPIRATION_HOURS))
            .build();

        return idempotencyRecordRepository.save(record);
    }

    @Scheduled(cron = "0 15 * * * *")
    @Transactional
    public void purgeExpiredRecords() {
        idempotencyRecordRepository.deleteByExpiresAtBefore(OffsetDateTime.now(ZoneOffset.UTC));
    }
}
