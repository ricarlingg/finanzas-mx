package com.finanzasmx.accounts;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateAccountRequest(
    @NotBlank(message = "El nombre de la cuenta es obligatorio")
    @Size(min = 2, max = 100, message = "El nombre debe tener entre 2 y 100 caracteres")
    String name,

    @NotBlank(message = "El tipo de cuenta es obligatorio")
    String accountType,

    @Pattern(regexp = "^-?[0-9]+(\\.[0-9]{2})?$", message = "El saldo inicial debe ser un número decimal válido")
    String initialBalance
) {
    public CreateAccountRequest {
        if (initialBalance == null || initialBalance.isBlank()) {
            initialBalance = "0.00";
        }
    }
}
