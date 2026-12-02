package com.finanzasmx.analytics;

import com.finanzasmx.common.MoneyDecimal;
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
    @MoneyDecimal
    private BigDecimal totalAssets;           // Activos totales en efectivo / bancos
    @MoneyDecimal
    private BigDecimal totalLiabilities;      // Deuda total en tarjetas de crédito
    @MoneyDecimal
    private BigDecimal netWorth;              // Patrimonio Neto (Activos - Pasivos)
    @MoneyDecimal
    private BigDecimal totalAvailableCredit;  // Línea de crédito disponible acumulada (Informativo)

    // 2. Flujo de Caja del Mes Calendario
    @MoneyDecimal
    private BigDecimal monthIncome;           // Ingresos netos del mes
    @MoneyDecimal
    private BigDecimal monthExpense;          // Gastos del mes
    @MoneyDecimal
    private BigDecimal monthNetSavings;       // Ahorro neto mensual (Ingresos - Gastos)
    @MoneyDecimal
    private BigDecimal savingsRate;           // % Tasa de ahorro

    // 3. Indicadores de Riesgo y Amortización
    @MoneyDecimal
    private BigDecimal upcomingMsiAmount;     // Cuotas MSI comprometidas para el mes
    @MoneyDecimal
    private BigDecimal creditUtilizationRate; // % Utilización de crédito global
    @MoneyDecimal
    private BigDecimal totalBudgetLimit;      // Presupuesto total programado en el mes
    @MoneyDecimal
    private BigDecimal safeToSpend;           // Capacidad de Gasto Seguro (Safe to Spend)

    private String currentMonthYear;
    private LocalDate calculationDate;
}
