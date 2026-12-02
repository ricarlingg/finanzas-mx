package com.finanzasmx.accounts;

import com.finanzasmx.common.MoneyDecimal;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class TransferResponse {
    private String id;
    private String fromAccountId;
    private String toAccountId;
    @MoneyDecimal
    private BigDecimal amount;
    private LocalDate transferDate;
    private String notes;
    private String status;
    @MoneyDecimal
    private BigDecimal fromAccountBalance;
    @MoneyDecimal
    private BigDecimal toAccountBalance;
    private boolean lowBalanceAlert;
    private OffsetDateTime createdAt;

    public static TransferResponse from(TransferEntity entity, BigDecimal fromBal, BigDecimal toBal) {
        return from(entity, fromBal, toBal, false);
    }

    public static TransferResponse from(TransferEntity entity, BigDecimal fromBal, BigDecimal toBal, boolean lowBalanceAlert) {
        return new TransferResponse(
                entity.getId(),
                entity.getFromAccountId(),
                entity.getToAccountId(),
                entity.getAmount(),
                entity.getTransferDate(),
                entity.getNotes(),
                entity.getStatus(),
                fromBal,
                toBal,
                lowBalanceAlert,
                entity.getCreatedAt()
        );
    }
}
