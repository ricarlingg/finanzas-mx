package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record SyncBatchRequest(
    @NotBlank(message = "client_id es obligatorio")
    String clientId,

    @NotEmpty(message = "mutations no puede estar vacío")
    @Size(max = 100, message = "Máximo 100 mutaciones por lote")
    @Valid
    List<MutationItem> mutations
) {}
