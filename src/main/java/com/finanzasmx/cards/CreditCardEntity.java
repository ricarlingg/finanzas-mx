package com.finanzasmx.cards;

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
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Data
@Entity
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "credit_cards")
public class CreditCardEntity {

    @Id
    @Column(name = "id", length = 32, nullable = false)
    private String id;

    @Column(name = "user_id", length = 32, nullable = false)
    private String userId;

    @Column(name = "bank", length = 100, nullable = false)
    private String bank;

    @Column(name = "name", length = 100, nullable = false)
    private String name;

    @Builder.Default
    @Column(name = "last_four", length = 4, nullable = false)
    private String lastFour = "";

    @Builder.Default
    @Column(name = "credit_limit", precision = 14, scale = 2, nullable = false)
    private BigDecimal creditLimit = BigDecimal.ZERO.setScale(2);

    @Builder.Default
    @Column(name = "current_balance", precision = 14, scale = 2, nullable = false)
    private BigDecimal currentBalance = BigDecimal.ZERO.setScale(2);

    @Column(name = "cut_day", nullable = false)
    private Integer cutDay;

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

    public BigDecimal getAvailableCredit() {
        BigDecimal diff = creditLimit.subtract(currentBalance).setScale(2, RoundingMode.HALF_UP);
        return diff.compareTo(BigDecimal.ZERO) < 0
            ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
            : diff;
    }
}
