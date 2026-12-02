package com.finanzasmx.cards;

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
public interface CreditCardRepository extends JpaRepository<CreditCardEntity, String> {

    List<CreditCardEntity> findAllByUserId(String userId);

    List<CreditCardEntity> findAllByUserIdAndDeletedAtIsNull(String userId);

    List<CreditCardEntity> findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(String userId, OffsetDateTime since);

    List<CreditCardEntity> findByUserIdAndDeletedAtGreaterThanEqual(String userId, OffsetDateTime since);

    List<CreditCardEntity> findAllByUserIdAndStatus(String userId, String status);

    Optional<CreditCardEntity> findByIdAndUserId(String id, String userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CreditCardEntity c WHERE c.id = :id AND c.userId = :userId")
    Optional<CreditCardEntity> findByIdAndUserIdForUpdate(@Param("id") String id, @Param("userId") String userId);
}
