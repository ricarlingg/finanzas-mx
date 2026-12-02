package com.finanzasmx.msi;

import com.finanzasmx.common.MoneyDecimal;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MsiPurchaseResponse {
    private String id;
    private String cardId;
    private String categoryId;
    private String name;
    private String merchant;
    @MoneyDecimal
    private BigDecimal totalAmount;
    private LocalDate purchaseDate;
    private Integer totalMonths;
    private LocalDate firstInstallmentDate;
    private String status;
    private List<MsiInstallmentResponse> installments;
    @MoneyDecimal
    private BigDecimal remainingDebt;
    private OffsetDateTime createdAt;

    public static MsiPurchaseResponse from(MsiPurchaseEntity entity, List<MsiInstallmentResponse> installments, BigDecimal remainingDebt) {
        return MsiPurchaseResponse.builder()
                .id(entity.getId())
                .cardId(entity.getCardId())
                .categoryId(entity.getCategoryId())
                .name(entity.getName())
                .merchant(entity.getMerchant())
                .totalAmount(entity.getTotalAmount())
                .purchaseDate(entity.getPurchaseDate())
                .totalMonths(entity.getTotalMonths())
                .firstInstallmentDate(entity.getFirstInstallmentDate())
                .status(entity.getStatus())
                .installments(installments)
                .remainingDebt(remainingDebt)
                .createdAt(entity.getCreatedAt())
                .build();
    }
}
