package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record MutationResult(
    UUID mutationId,
    String status,
    String temporaryId,
    String canonicalId,
    String errorDetail,
    Long serverVersion,
    Object serverState
) {
    public MutationResult(
        UUID mutationId,
        String status,
        String temporaryId,
        String canonicalId,
        String errorDetail
    ) {
        this(mutationId, status, temporaryId, canonicalId, errorDetail, null, null);
    }
}
