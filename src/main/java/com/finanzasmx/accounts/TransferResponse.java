package com.finanzasmx.accounts;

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
    private BigDecimal amount;
    private LocalDate transferDate;
    private String notes;
    private String status;
    private BigDecimal fromAccountBalance;
    private BigDecimal toAccountBalance;
    private OffsetDateTime createdAt;

    public static TransferResponse from(TransferEntity entity, BigDecimal fromBal, BigDecimal toBal) {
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
                entity.getCreatedAt()
        );
    }
}
