package com.finanzasmx.msi;

import jakarta.persistence.*;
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
@Table(name = "msi_purchases")
public class MsiPurchaseEntity {

    @Id
    @Column(name = "id", length = 32, nullable = false)
    private String id;

    @Column(name = "user_id", length = 32, nullable = false)
    private String userId;

    @Column(name = "card_id", length = 32, nullable = false)
    private String cardId;

    @Column(name = "category_id", length = 32)
    private String categoryId;

    @Column(name = "name", length = 150, nullable = false)
    private String name;

    @Builder.Default
    @Column(name = "merchant", length = 150, nullable = false)
    private String merchant = "";

    @Column(name = "total_amount", precision = 14, scale = 2, nullable = false)
    private BigDecimal totalAmount;

    @Column(name = "purchase_date", nullable = false)
    private LocalDate purchaseDate;

    @Column(name = "total_months", nullable = false)
    private Integer totalMonths;

    @Column(name = "first_installment_date", nullable = false)
    private LocalDate firstInstallmentDate;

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
