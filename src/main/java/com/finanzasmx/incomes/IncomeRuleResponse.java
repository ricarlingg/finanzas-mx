package com.finanzasmx.incomes;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.finanzasmx.common.MoneyDecimal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record IncomeRuleResponse(
    String id,
    String accountId,
    String categoryId,
    String name,
    @MoneyDecimal BigDecimal amount,
    String frequency,
    LocalDate startDate,
    LocalDate nextGenerationDate,
    String status,
    int generatedTransactionsCount,
    OffsetDateTime createdAt
) {
    public static IncomeRuleResponse fromEntity(IncomeRuleEntity e, int generatedCount) {
        return new IncomeRuleResponse(
            e.getId(),
            e.getAccountId(),
            e.getCategoryId(),
            e.getName(),
            e.getAmount(),
            e.getFrequency(),
            e.getStartDate(),
            e.getNextGenerationDate(),
            e.getStatus(),
            generatedCount,
            e.getCreatedAt()
        );
    }
}
