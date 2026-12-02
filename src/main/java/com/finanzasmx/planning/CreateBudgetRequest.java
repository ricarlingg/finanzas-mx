package com.finanzasmx.planning;

import com.finanzasmx.common.MoneyDecimal;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
public class CreateBudgetRequest {

    @NotBlank(message = "El nombre del presupuesto es obligatorio")
    private String name;

    @NotBlank(message = "La categoría es obligatoria")
    private String categoryId;

    @NotNull(message = "El límite presupuestal es obligatorio")
    @DecimalMin(value = "0.01", message = "El límite debe ser mayor a cero")
    @MoneyDecimal
    private BigDecimal limitAmount;

    @NotBlank(message = "El mes y año es obligatorio (formato YYYY-MM)")
    @Pattern(regexp = "^\\d{4}-(0[1-9]|1[0-2])$", message = "El formato de mes debe ser YYYY-MM")
    private String monthYear;
}
