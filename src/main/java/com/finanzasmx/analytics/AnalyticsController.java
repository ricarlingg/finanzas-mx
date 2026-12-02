package com.finanzasmx.analytics;

import com.finanzasmx.auth.UserEntity;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/api/v1/analytics", "/api/analytics"})
@RequiredArgsConstructor
@Tag(name = "Analíticas Financieras", description = "Cómputo consolidado de 12 KPIs patrimoniales y Safe to Spend")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    @GetMapping("/dashboard")
    @Operation(summary = "Consultar tablero de 12 KPIs", description = "Obtiene los KPIs patrimoniales, flujo de caja del mes y capacidad de gasto seguro")
    public ResponseEntity<DashboardKpisResponse> getDashboard(
            @AuthenticationPrincipal UserEntity user,
            @RequestParam(name = "month_year", required = false) String monthYear) {
        return ResponseEntity.ok(analyticsService.calculateDashboardKpis(user.getId(), monthYear));
    }
}
