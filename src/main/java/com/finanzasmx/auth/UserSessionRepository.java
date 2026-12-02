package com.finanzasmx.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.Optional;

@Repository
public interface UserSessionRepository extends JpaRepository<UserSessionEntity, String> {
    Optional<UserSessionEntity> findByTokenHash(String tokenHash);
    void deleteByTokenHash(String tokenHash);
    void deleteByUserId(String userId);
    void deleteByExpiresAtBefore(OffsetDateTime threshold);
    long countByExpiresAtAfter(OffsetDateTime threshold);
    long countByUserIdAndExpiresAtAfter(String userId, OffsetDateTime threshold);
}
