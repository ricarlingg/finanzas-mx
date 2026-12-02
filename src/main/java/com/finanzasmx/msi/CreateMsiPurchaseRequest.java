package com.finanzasmx.msi;

import com.finanzasmx.common.MoneyDecimal;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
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
public class CreateMsiPurchaseRequest {

    @NotBlank(message = "La tarjeta de crédito es obligatoria")
    private String cardId;

    private String categoryId;

    @NotBlank(message = "El nombre o concepto de la compra es obligatorio")
    private String name;

    private String merchant;

    @NotNull(message = "El monto total es obligatorio")
    @DecimalMin(value = "1.00", message = "El importe mínimo financiable es 1.00")
    @MoneyDecimal
    private BigDecimal totalAmount;

    @NotNull(message = "La fecha de compra es obligatoria")
    private LocalDate purchaseDate;

    @NotNull(message = "El plazo en meses es obligatorio")
    @Min(value = 2, message = "El plazo mínimo es 2 meses")
    private Integer totalMonths;

    @NotNull(message = "La fecha de la primera cuota es obligatoria")
    private LocalDate firstInstallmentDate;

    private Boolean autoMarkPastPaid = Boolean.TRUE;
}
