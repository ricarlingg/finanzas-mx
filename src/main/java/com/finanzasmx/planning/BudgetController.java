package com.finanzasmx.planning;

import com.finanzasmx.auth.UserEntity;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/v1/budgets", "/api/budgets"})
@RequiredArgsConstructor
@Tag(name = "Presupuestos", description = "Planificación mensual de gastos por categoría y control de alertas")
public class BudgetController {

    private final BudgetService budgetService;

    @PostMapping
    @Operation(summary = "Crear o actualizar presupuesto", description = "Define el límite de gasto para una categoría en un mes calendario")
    public ResponseEntity<BudgetResponse> createBudget(
            @AuthenticationPrincipal UserEntity user,
            @Valid @RequestBody CreateBudgetRequest request) {
        BudgetResponse response = budgetService.createBudget(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    @Operation(summary = "Consultar presupuestos del mes", description = "Lista los presupuestos calculando gasto ejecutado, porcentaje y nivel de alerta")
    public ResponseEntity<List<BudgetResponse>> listBudgets(
            @AuthenticationPrincipal UserEntity user,
            @RequestParam(name = "month_year", required = false) String monthYear) {
        return ResponseEntity.ok(budgetService.listBudgets(user.getId(), monthYear));
    }
}
