package com.finanzasmx.accounts;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface AccountRepository extends JpaRepository<AccountEntity, String> {

    List<AccountEntity> findAllByUserId(String userId);

    List<AccountEntity> findAllByUserIdAndDeletedAtIsNull(String userId);

    List<AccountEntity> findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(String userId, OffsetDateTime since);

    List<AccountEntity> findByUserIdAndDeletedAtGreaterThanEqual(String userId, OffsetDateTime since);

    List<AccountEntity> findAllByUserIdAndStatus(String userId, String status);

    Optional<AccountEntity> findByIdAndUserId(String id, String userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM AccountEntity a WHERE a.id = :id AND a.userId = :userId")
    Optional<AccountEntity> findByIdAndUserIdForUpdate(@Param("id") String id, @Param("userId") String userId);
}
