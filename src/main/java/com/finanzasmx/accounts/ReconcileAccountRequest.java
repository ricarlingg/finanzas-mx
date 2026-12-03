package com.finanzasmx.accounts;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.finanzasmx.common.MoneyDecimal;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record ReconcileAccountRequest(
    @NotNull(message = "El saldo real del banco es obligatorio")
    @MoneyDecimal
    BigDecimal realBalance,
    String notes
) {}
