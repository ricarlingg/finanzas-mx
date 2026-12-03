package com.finanzasmx.transactions;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateCategoryRequest(
    @NotBlank(message = "El nombre de la categoría es obligatorio")
    String name,

    @NotBlank(message = "El tipo de categoría es obligatorio")
    @Pattern(regexp = "^(expense|income)$", message = "El tipo debe ser 'expense' o 'income'")
    String type,

    String icon,
    String color
) {}
