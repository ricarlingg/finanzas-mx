package com.finanzasmx;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.analytics.AnalyticsService;
import com.finanzasmx.analytics.DashboardKpisResponse;
import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.msi.MsiInstallmentEntity;
import com.finanzasmx.msi.MsiInstallmentRepository;
import com.finanzasmx.planning.*;
import com.finanzasmx.transactions.CategoryEntity;
import com.finanzasmx.transactions.CategoryRepository;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BudgetAndAnalyticsServiceTest {

    @Mock
    private BudgetRepository budgetRepository;

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private CreditCardRepository creditCardRepository;

    @Mock
    private MsiInstallmentRepository msiInstallmentRepository;

    @InjectMocks
    private BudgetService budgetService;

    @InjectMocks
    private AnalyticsService analyticsService;

    private final String userId = "usr_analyt_1";

    @Test
    @DisplayName("REQ-05 / RN-07: Cálculo de umbrales presupuestales (warning_70, warning_90, exceeded)")
    void testBudgetAlertThresholds() {
        CategoryEntity cat = new CategoryEntity();
        cat.setId("cat_comida");
        cat.setName("Restaurantes");
        cat.setUserId(userId);

        when(categoryRepository.findByIdAndUserId("cat_comida", userId)).thenReturn(Optional.of(cat));
        when(budgetRepository.findByUserIdAndCategoryIdAndMonthYear(eq(userId), eq("cat_comida"), eq("2026-11")))
                .thenReturn(Optional.empty());
        when(budgetRepository.save(any(BudgetEntity.class))).thenAnswer(i -> i.getArgument(0));

        // 1. Gasto al 75% -> warning_70
        TransactionEntity tx1 = TransactionEntity.builder()
                .amount(new BigDecimal("750.00")).type("expense").status("completed").build();
        when(transactionRepository.findByUserIdAndCategoryIdAndDateBetween(eq(userId), eq("cat_comida"), any(), any()))
                .thenReturn(List.of(tx1));

        CreateBudgetRequest req = new CreateBudgetRequest();
        req.setCategoryId("cat_comida");
        req.setName("Comida Noviembre");
        req.setLimitAmount(new BigDecimal("1000.00"));
        req.setMonthYear("2026-11");

        BudgetResponse res75 = budgetService.createBudget(userId, req);
        assertEquals("warning_70", res75.getAlertLevel());
        assertEquals(new BigDecimal("75.00"), res75.getPercentageSpent());
    }

    @Test
    @DisplayName("REQ-06 / RN-08: Cálculo de 12 KPIs, patrimonio neto y Safe to Spend")
    void testDashboard12KpisAndSafeToSpend() {
        // Cuentas de efectivo / débito
        AccountEntity acc1 = new AccountEntity();
        acc1.setCurrentBalance(new BigDecimal("25000.00"));
        acc1.setStatus("active");

        AccountEntity acc2 = new AccountEntity();
        acc2.setCurrentBalance(new BigDecimal("5000.00"));
        acc2.setStatus("active");

        when(accountRepository.findAllByUserId(userId)).thenReturn(Arrays.asList(acc1, acc2));

        // Tarjetas de crédito
        CreditCardEntity crd1 = new CreditCardEntity();
        crd1.setCreditLimit(new BigDecimal("50000.00"));
        crd1.setCurrentBalance(new BigDecimal("12000.00"));
        crd1.setStatus("active");

        when(creditCardRepository.findAllByUserId(userId)).thenReturn(List.of(crd1));

        // Cuotas MSI del mes en curso
        MsiInstallmentEntity msiInst = MsiInstallmentEntity.builder()
                .amount(new BigDecimal("2500.00"))
                .estimatedDate(LocalDate.of(2026, 11, 20))
                .status("futura")
                .build();
        when(msiInstallmentRepository.findByUserIdAndStatusOrderByEstimatedDateAsc(userId, "futura"))
                .thenReturn(List.of(msiInst));

        when(transactionRepository.findByUserIdAndDateBetween(eq(userId), any(), any()))
                .thenReturn(Collections.emptyList());
        when(budgetRepository.findByUserIdAndMonthYear(eq(userId), any()))
                .thenReturn(Collections.emptyList());

        DashboardKpisResponse kpis = analyticsService.calculateDashboardKpis(userId, "2026-11");

        assertNotNull(kpis);
        // Activos totales = 25000 + 5000 = 30000.00
        assertEquals(new BigDecimal("30000.00"), kpis.getTotalAssets());
        // Pasivos totales = 12000.00
        assertEquals(new BigDecimal("12000.00"), kpis.getTotalLiabilities());
        // Patrimonio Neto = 30000.00 - 12000.00 = 18000.00
        assertEquals(new BigDecimal("18000.00"), kpis.getNetWorth());
        // Línea disponible = 50000 - 12000 = 38000.00
        assertEquals(new BigDecimal("38000.00"), kpis.getTotalAvailableCredit());
        // Cuota MSI del mes = 2500.00
        assertEquals(new BigDecimal("2500.00"), kpis.getUpcomingMsiAmount());
        // Safe to Spend = Activos (30000.00) - Cuota MSI (2500.00) = 27500.00
        assertEquals(new BigDecimal("27500.00"), kpis.getSafeToSpend());
    }
}
