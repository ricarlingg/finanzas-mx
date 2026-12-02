package com.finanzasmx.cards;

import com.finanzasmx.common.MoneyDecimal;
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
    @MoneyDecimal
    private BigDecimal amount;
    private LocalDate paymentDate;
    private String allocationType;
    private String status;
    @MoneyDecimal
    private BigDecimal updatedAccountBalance;
    @MoneyDecimal
    private BigDecimal updatedCardDebt;
    @MoneyDecimal
    private BigDecimal updatedAvailableCredit;
    private int reconciledMsiInstallmentsCount;
    private boolean lowBalanceAlert;
    private OffsetDateTime createdAt;

    public static PaymentResponse from(PaymentEntity entity, BigDecimal accBal, BigDecimal cardDebt,
                                        BigDecimal availCredit, int reconciledCount) {
        return from(entity, accBal, cardDebt, availCredit, reconciledCount, false);
    }

    public static PaymentResponse from(PaymentEntity entity, BigDecimal accBal, BigDecimal cardDebt,
                                        BigDecimal availCredit, int reconciledCount, boolean lowBalanceAlert) {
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
                .lowBalanceAlert(lowBalanceAlert)
                .createdAt(entity.getCreatedAt())
                .build();
    }
}
