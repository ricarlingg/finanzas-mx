package com.finanzasmx.accounts;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
public class CreateTransferRequest {

    @NotBlank(message = "La cuenta de origen es obligatoria")
    private String fromAccountId;

    @NotBlank(message = "La cuenta de destino es obligatoria")
    private String toAccountId;

    @NotNull(message = "El importe es obligatorio")
    @DecimalMin(value = "0.01", message = "El importe debe ser mayor a cero")
    private BigDecimal amount;

    @NotNull(message = "La fecha de transferencia es obligatoria")
    private LocalDate date;

    private String notes;
}
