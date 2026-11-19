package com.finanzasmx.analytics;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardKpisResponse {
    // 1. Patrimonio y Balances Generales (RN-08)
    private BigDecimal totalAssets;           // Activos totales en efectivo / bancos
    private BigDecimal totalLiabilities;      // Deuda total en tarjetas de crédito
    private BigDecimal netWorth;              // Patrimonio Neto (Activos - Pasivos)
    private BigDecimal totalAvailableCredit;  // Línea de crédito disponible acumulada (Informativo)

    // 2. Flujo de Caja del Mes Calendario
    private BigDecimal monthIncome;           // Ingresos netos del mes
    private BigDecimal monthExpense;          // Gastos del mes
    private BigDecimal monthNetSavings;       // Ahorro neto mensual (Ingresos - Gastos)
    private BigDecimal savingsRate;           // % Tasa de ahorro

    // 3. Indicadores de Riesgo y Amortización
    private BigDecimal upcomingMsiAmount;     // Cuotas MSI comprometidas para el mes
    private BigDecimal creditUtilizationRate; // % Utilización de crédito global
    private BigDecimal totalBudgetLimit;      // Presupuesto total programado en el mes
    private BigDecimal safeToSpend;           // Capacidad de Gasto Seguro (Safe to Spend)

    private String currentMonthYear;
    private LocalDate calculationDate;
}
