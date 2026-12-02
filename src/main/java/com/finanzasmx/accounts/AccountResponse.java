package com.finanzasmx.accounts;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.finanzasmx.common.MoneyUtils;

import java.time.OffsetDateTime;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AccountResponse(
    String id,
    String name,
    String accountType,
    String currentBalance,
    String status,
    OffsetDateTime createdAt,
    Long version,
    OffsetDateTime updatedAt
) {
    public static AccountResponse fromEntity(AccountEntity entity) {
        return new AccountResponse(
            entity.getId(),
            entity.getName(),
            entity.getAccountType(),
            MoneyUtils.format(entity.getCurrentBalance()),
            entity.getStatus(),
            entity.getCreatedAt(),
            entity.getVersion(),
            entity.getUpdatedAt()
        );
    }
}
