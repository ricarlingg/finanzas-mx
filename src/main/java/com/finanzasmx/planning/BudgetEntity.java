package com.finanzasmx.planning;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Data
@Entity
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "budgets")
public class BudgetEntity {

    @Id
    @Column(name = "id", length = 32, nullable = false)
    private String id;

    @Column(name = "user_id", length = 32, nullable = false)
    private String userId;

    @Column(name = "name", length = 100, nullable = false)
    private String name;

    @Column(name = "category_id", length = 32, nullable = false)
    private String categoryId;

    @Column(name = "limit_amount", precision = 14, scale = 2, nullable = false)
    private BigDecimal limitAmount;

    @Builder.Default
    @Column(name = "period", length = 20, nullable = false)
    private String period = "mensual";

    @Column(name = "month_year", length = 7, nullable = false)
    private String monthYear; // 'YYYY-MM'

    @Builder.Default
    @Column(name = "status", length = 20, nullable = false)
    private String status = "active";

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();
}
