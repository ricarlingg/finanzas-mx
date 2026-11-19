package com.finanzasmx.transactions;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateCategoryRequest(
    @NotBlank(message = "El nombre de la categoría es obligatorio")
    String name,

    @NotBlank(message = "El tipo de categoría es obligatorio (expense/income)")
    String type,

    String icon,

    @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "El color debe ser un código hexadecimal válido (ej. #10b981)")
    String color
) {
    public CreateCategoryRequest {
        if (icon == null || icon.isBlank()) {
            icon = "tag";
        }
        if (color == null || color.isBlank()) {
            color = "#10b981";
        }
    }
}
