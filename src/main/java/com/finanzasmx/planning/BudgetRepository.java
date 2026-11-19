package com.finanzasmx.planning;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface BudgetRepository extends JpaRepository<BudgetEntity, String> {
    List<BudgetEntity> findByUserIdAndMonthYear(String userId, String monthYear);
    List<BudgetEntity> findByUserId(String userId);
    Optional<BudgetEntity> findByUserIdAndCategoryIdAndMonthYear(String userId, String categoryId, String monthYear);
}
