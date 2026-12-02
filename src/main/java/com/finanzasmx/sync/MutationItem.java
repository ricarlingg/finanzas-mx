package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotNull;

import java.time.OffsetDateTime;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record MutationItem(
    @NotNull(message = "mutation_id es obligatorio")
    UUID mutationId,

    @NotNull(message = "entity_name es obligatorio")
    String entityName,

    @NotNull(message = "operation_type es obligatorio")
    String operationType,

    OffsetDateTime clientTimestamp,

    @NotNull(message = "idempotency_key es obligatorio")
    UUID idempotencyKey,

    JsonNode payload,

    String entityId,

    Long baseVersion
) {
    public MutationItem(
        UUID mutationId,
        String entityName,
        String operationType,
        OffsetDateTime clientTimestamp,
        UUID idempotencyKey,
        JsonNode payload
    ) {
        this(mutationId, entityName, operationType, clientTimestamp, idempotencyKey, payload, null, null);
    }
}
