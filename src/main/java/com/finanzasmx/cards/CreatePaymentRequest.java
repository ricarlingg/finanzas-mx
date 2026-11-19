package com.finanzasmx.cards;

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
public class CreatePaymentRequest {

    @NotBlank(message = "La cuenta bancaria de origen es obligatoria")
    private String fromAccountId;

    @NotNull(message = "El monto del pago es obligatorio")
    @DecimalMin(value = "0.01", message = "El importe a pagar debe ser mayor a cero")
    private BigDecimal amount;

    @NotNull(message = "La fecha del pago es obligatoria")
    private LocalDate paymentDate;

    private String allocationType = "saldo_actual";
}
