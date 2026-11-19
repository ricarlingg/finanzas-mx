package com.finanzasmx.cards;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentResponse {
    private String id;
    private String fromAccountId;
    private String cardId;
    private BigDecimal amount;
    private LocalDate paymentDate;
    private String allocationType;
    private String status;
    private BigDecimal updatedAccountBalance;
    private BigDecimal updatedCardDebt;
    private BigDecimal updatedAvailableCredit;
    private int reconciledMsiInstallmentsCount;
    private OffsetDateTime createdAt;

    public static PaymentResponse from(PaymentEntity entity, BigDecimal accBal, BigDecimal cardDebt,
                                        BigDecimal availCredit, int reconciledCount) {
        return PaymentResponse.builder()
                .id(entity.getId())
                .fromAccountId(entity.getFromAccountId())
                .cardId(entity.getCardId())
                .amount(entity.getAmount())
                .paymentDate(entity.getPaymentDate())
                .allocationType(entity.getAllocationType())
                .status(entity.getStatus())
                .updatedAccountBalance(accBal)
                .updatedCardDebt(cardDebt)
                .updatedAvailableCredit(availCredit)
                .reconciledMsiInstallmentsCount(reconciledCount)
                .createdAt(entity.getCreatedAt())
                .build();
    }
}
