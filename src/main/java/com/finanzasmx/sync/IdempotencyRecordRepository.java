package com.finanzasmx.sync;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface IdempotencyRecordRepository extends JpaRepository<IdempotencyRecordEntity, IdempotencyRecordId> {

    Optional<IdempotencyRecordEntity> findByUserIdAndEndpointAndIdempotencyKey(
        String userId,
        String endpoint,
        UUID idempotencyKey
    );

    void deleteByUserIdAndEndpointAndIdempotencyKey(
        String userId,
        String endpoint,
        UUID idempotencyKey
    );

    void deleteByExpiresAtBefore(OffsetDateTime threshold);
}
