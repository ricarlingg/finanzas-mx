package com.finanzasmx.incomes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Data
@Entity
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "income_rules")
public class IncomeRuleEntity {

    @Id
    @Column(name = "id", length = 32, nullable = false)
    private String id;

    @Column(name = "user_id", length = 32, nullable = false)
    private String userId;

    @Column(name = "account_id", length = 32, nullable = false)
    private String accountId;

    @Column(name = "category_id", length = 32)
    private String categoryId;

    @Column(name = "name", length = 120, nullable = false)
    private String name;

    @Column(name = "amount", precision = 14, scale = 2, nullable = false)
    private BigDecimal amount;

    @Column(name = "frequency", length = 30, nullable = false)
    private String frequency; // quincenal_15_ultimo, catorcenal, mensual

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "next_generation_date", nullable = false)
    private LocalDate nextGenerationDate;

    @Builder.Default
    @Column(name = "status", length = 20, nullable = false)
    private String status = "active";

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);

    @Version
    @Builder.Default
    @Column(name = "version", nullable = false)
    private Long version = 1L;

    @Builder.Default
    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now(ZoneOffset.UTC);

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    @PrePersist
    @PreUpdate
    void touchUpdatedAt() {
        this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
    }
}
