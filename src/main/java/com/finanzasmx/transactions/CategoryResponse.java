package com.finanzasmx.transactions;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CategoryResponse(
    String id,
    String name,
    String type,
    String icon,
    String color
) {
    public static CategoryResponse fromEntity(CategoryEntity entity) {
        return new CategoryResponse(
            entity.getId(),
            entity.getName(),
            entity.getType(),
            entity.getIcon(),
            entity.getColor()
        );
    }
}
