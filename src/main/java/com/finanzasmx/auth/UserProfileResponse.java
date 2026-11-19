package com.finanzasmx.auth;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.OffsetDateTime;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record UserProfileResponse(
    String id,
    String name,
    String email,
    String currency,
    OffsetDateTime createdAt
) {
    public static UserProfileResponse fromEntity(UserEntity entity) {
        return new UserProfileResponse(
            entity.getId(),
            entity.getName(),
            entity.getEmail(),
            entity.getCurrency(),
            entity.getCreatedAt()
        );
    }
}
