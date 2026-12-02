package com.finanzasmx.msi;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
public class EarlyPayoffMsiRequest {

    @NotBlank(message = "La cuenta bancaria de origen es obligatoria para liquidación anticipada")
    private String fromAccountId;

    @NotNull(message = "La fecha de liquidación es obligatoria")
    private LocalDate paymentDate;
}
