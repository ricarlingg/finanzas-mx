package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record SyncBatchRequest(
    @NotBlank(message = "client_id es obligatorio")
    String clientId,

    @NotEmpty(message = "mutations no puede estar vacío")
    List<MutationItem> mutations
) {}
