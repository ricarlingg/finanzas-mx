package com.finanzasmx.planning;

import com.finanzasmx.common.MoneyDecimal;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BudgetResponse {
    private String id;
    private String name;
    private String categoryId;
    private String categoryName;
    @MoneyDecimal
    private BigDecimal limitAmount;
    @MoneyDecimal
    private BigDecimal spentAmount;
    @MoneyDecimal
    private BigDecimal remainingAmount;
    @MoneyDecimal
    private BigDecimal percentageSpent;
    private String alertLevel; // 'normal', 'warning_70', 'warning_90', 'exceeded'
    private String monthYear;
    private String status;
    private OffsetDateTime createdAt;

    public static BudgetResponse from(BudgetEntity entity, String catName, BigDecimal spent) {
        BigDecimal limit = entity.getLimitAmount();
        BigDecimal remaining = limit.subtract(spent);
        
        BigDecimal percentage = BigDecimal.ZERO;
        if (limit.compareTo(BigDecimal.ZERO) > 0) {
            percentage = spent.multiply(BigDecimal.valueOf(100))
                    .divide(limit, 2, java.math.RoundingMode.HALF_UP);
        }

        String alertLevel = "normal";
        if (percentage.compareTo(BigDecimal.valueOf(100)) >= 0) {
            alertLevel = "exceeded";
        } else if (percentage.compareTo(BigDecimal.valueOf(90)) >= 0) {
            alertLevel = "warning_90";
        } else if (percentage.compareTo(BigDecimal.valueOf(70)) >= 0) {
            alertLevel = "warning_70";
        }

        return BudgetResponse.builder()
                .id(entity.getId())
                .name(entity.getName())
                .categoryId(entity.getCategoryId())
                .categoryName(catName)
                .limitAmount(limit)
                .spentAmount(spent)
                .remainingAmount(remaining)
                .percentageSpent(percentage)
                .alertLevel(alertLevel)
                .monthYear(entity.getMonthYear())
                .status(entity.getStatus())
                .createdAt(entity.getCreatedAt())
                .build();
    }
}
