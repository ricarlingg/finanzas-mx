package com.finanzasmx.incomes;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IncomeRuleRepository extends JpaRepository<IncomeRuleEntity, String> {
    List<IncomeRuleEntity> findAllByUserIdAndDeletedAtIsNull(String userId);
    List<IncomeRuleEntity> findAllByStatusAndDeletedAtIsNull(String status);
}
