package com.finanzasmx.cards;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateCreditCardRequest(
    @NotBlank(message = "El banco emisor es obligatorio")
    String bank,

    @NotBlank(message = "El nombre de la tarjeta es obligatorio")
    String name,

    @Pattern(regexp = "^[0-9]{0,4}$", message = "Solo se permiten los últimos 4 dígitos. Prohibido almacenar PAN o CVV")
    String lastFour,

    @NotBlank(message = "El límite de crédito es obligatorio")
    @Pattern(regexp = "^[0-9]+(\\.[0-9]{2})?$", message = "El límite de crédito debe ser un número decimal válido")
    String creditLimit,

    @NotNull(message = "El día de corte es obligatorio")
    @Min(value = 1, message = "El día de corte debe ser entre 1 y 31")
    @Max(value = 31, message = "El día de corte debe ser entre 1 y 31")
    Integer cutDay,

    @Pattern(regexp = "^[0-9]+(\\.[0-9]{2})?$", message = "El saldo inicial debe ser un número decimal válido")
    String initialBalance
) {
    public CreateCreditCardRequest {
        if (lastFour == null) {
            lastFour = "";
        }
        if (initialBalance == null || initialBalance.isBlank()) {
            initialBalance = "0.00";
        }
    }
}
