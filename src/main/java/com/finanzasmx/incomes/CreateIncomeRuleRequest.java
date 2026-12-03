package com.finanzasmx.incomes;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.finanzasmx.common.MoneyDecimal;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.LocalDate;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateIncomeRuleRequest(
    @NotBlank(message = "La cuenta destino es obligatoria")
    String accountId,

    String categoryId,

    @NotBlank(message = "El nombre del ingreso es obligatorio")
    String name,

    @NotNull(message = "El monto es obligatorio")
    @DecimalMin(value = "0.01", message = "El monto debe ser mayor a cero")
    @MoneyDecimal
    BigDecimal amount,

    @NotBlank(message = "La frecuencia es obligatoria")
    @Pattern(regexp = "^(quincenal_15_ultimo|catorcenal|mensual)$", message = "Frecuencia inválida")
    String frequency,

    @NotNull(message = "La fecha de inicio es obligatoria")
    LocalDate startDate
) {}
