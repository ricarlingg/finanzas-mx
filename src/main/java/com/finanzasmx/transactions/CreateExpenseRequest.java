package com.finanzasmx.transactions;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateExpenseRequest(
    @NotBlank(message = "client_tx_id es obligatorio para trazabilidad offline")
    String clientTxId,

    String accountId,

    String cardId,

    String categoryId,

    @NotBlank(message = "El importe es obligatorio")
    @Pattern(regexp = "^[0-9]+(\\.[0-9]{2})?$", message = "El importe debe ser un número decimal estrictamente positivo con 2 decimales")
    String amount,

    @NotBlank(message = "La descripción es obligatoria")
    String description,

    String merchant,

    @NotBlank(message = "El método de pago es obligatorio")
    String paymentMethod,

    @NotNull(message = "La fecha del gasto es obligatoria")
    LocalDate date
) {}
