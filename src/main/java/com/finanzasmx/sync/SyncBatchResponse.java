package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.OffsetDateTime;
import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record SyncBatchResponse(
    OffsetDateTime processedAt,
    OffsetDateTime serverTimestamp,
    List<MutationResult> results
) {}
