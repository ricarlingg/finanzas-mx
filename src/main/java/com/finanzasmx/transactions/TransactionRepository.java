package com.finanzasmx.transactions;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface TransactionRepository extends JpaRepository<TransactionEntity, String> {

    List<TransactionEntity> findAllByUserId(String userId);

    List<TransactionEntity> findAllByUserIdAndDeletedAtIsNull(String userId);

    List<TransactionEntity> findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(String userId, OffsetDateTime since);

    List<TransactionEntity> findByUserIdAndDeletedAtGreaterThanEqual(String userId, OffsetDateTime since);

    Optional<TransactionEntity> findByIdAndUserId(String id, String userId);

    @Query("SELECT t FROM TransactionEntity t WHERE t.userId = :userId " +
           "AND t.amount = :amount " +
           "AND t.type = 'expense' " +
           "AND t.status = 'completed' " +
           "AND t.date >= :startDate AND t.date <= :endDate")
    List<TransactionEntity> findPotentialDuplicates(
        @Param("userId") String userId,
        @Param("amount") BigDecimal amount,
        @Param("startDate") LocalDate startDate,
        @Param("endDate") LocalDate endDate
    );

    List<TransactionEntity> findByUserIdAndCategoryIdAndDateBetween(
        String userId,
        String categoryId,
        LocalDate startDate,
        LocalDate endDate
    );

    List<TransactionEntity> findByUserIdAndDateBetween(
        String userId,
        LocalDate startDate,
        LocalDate endDate
    );
}
