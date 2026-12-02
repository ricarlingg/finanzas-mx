package com.finanzasmx.cards;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.finanzasmx.common.MoneyUtils;

import java.time.OffsetDateTime;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreditCardResponse(
    String id,
    String bank,
    String name,
    String lastFour,
    String creditLimit,
    String currentBalance,
    String availableCredit,
    Integer cutDay,
    String status,
    OffsetDateTime createdAt,
    Long version,
    OffsetDateTime updatedAt
) {
    public static CreditCardResponse fromEntity(CreditCardEntity entity) {
        return new CreditCardResponse(
            entity.getId(),
            entity.getBank(),
            entity.getName(),
            entity.getLastFour(),
            MoneyUtils.format(entity.getCreditLimit()),
            MoneyUtils.format(entity.getCurrentBalance()),
            MoneyUtils.format(entity.getAvailableCredit()),
            entity.getCutDay(),
            entity.getStatus(),
            entity.getCreatedAt(),
            entity.getVersion(),
            entity.getUpdatedAt()
        );
    }
}
