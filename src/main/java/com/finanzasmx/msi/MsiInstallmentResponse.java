package com.finanzasmx.msi;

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
public class MsiInstallmentResponse {
    private String id;
    private String msiPurchaseId;
    private String cardId;
    private Integer installmentNumber;
    private Integer totalInstallments;
    private BigDecimal amount;
    private LocalDate estimatedDate;
    private LocalDate paymentDate;
    private String paymentOrigin;
    private String status;
    private String notes;
    private OffsetDateTime createdAt;

    public static MsiInstallmentResponse from(MsiInstallmentEntity entity) {
        return MsiInstallmentResponse.builder()
                .id(entity.getId())
                .msiPurchaseId(entity.getMsiPurchaseId())
                .cardId(entity.getCardId())
                .installmentNumber(entity.getInstallmentNumber())
                .totalInstallments(entity.getTotalInstallments())
                .amount(entity.getAmount())
                .estimatedDate(entity.getEstimatedDate())
                .paymentDate(entity.getPaymentDate())
                .paymentOrigin(entity.getPaymentOrigin())
                .status(entity.getStatus())
                .notes(entity.getNotes())
                .createdAt(entity.getCreatedAt())
                .build();
    }
}
