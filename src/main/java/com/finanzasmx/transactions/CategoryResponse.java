package com.finanzasmx.transactions;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.OffsetDateTime;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CategoryResponse(
    String id,
    String name,
    String type,
    String icon,
    String color,
    Long version,
    OffsetDateTime updatedAt
) {
    public static CategoryResponse fromEntity(CategoryEntity entity) {
        return new CategoryResponse(
            entity.getId(),
            entity.getName(),
            entity.getType(),
            entity.getIcon(),
            entity.getColor(),
            entity.getVersion(),
            entity.getUpdatedAt()
        );
    }
}
