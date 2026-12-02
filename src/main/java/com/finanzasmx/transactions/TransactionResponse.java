package com.finanzasmx.transactions;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.finanzasmx.common.MoneyUtils;

import java.time.LocalDate;
import java.time.OffsetDateTime;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record TransactionResponse(
    String id,
    String userId,
    String accountId,
    String cardId,
    String categoryId,
    String type,
    String amount,
    String description,
    String merchant,
    String paymentMethod,
    LocalDate date,
    String status,
    OffsetDateTime createdAt,
    Long version,
    OffsetDateTime updatedAt
) {
    public static TransactionResponse fromEntity(TransactionEntity entity) {
        return new TransactionResponse(
            entity.getId(),
            entity.getUserId(),
            entity.getAccountId(),
            entity.getCardId(),
            entity.getCategoryId(),
            entity.getType(),
            MoneyUtils.format(entity.getAmount()),
            entity.getDescription(),
            entity.getMerchant(),
            entity.getPaymentMethod(),
            entity.getDate(),
            entity.getStatus(),
            entity.getCreatedAt(),
            entity.getVersion(),
            entity.getUpdatedAt()
        );
    }
}
