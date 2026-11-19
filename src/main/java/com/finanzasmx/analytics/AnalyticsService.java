package com.finanzasmx.analytics;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.msi.MsiInstallmentEntity;
import com.finanzasmx.msi.MsiInstallmentRepository;
import com.finanzasmx.planning.BudgetEntity;
import com.finanzasmx.planning.BudgetRepository;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AnalyticsService {

    private final AccountRepository accountRepository;
    private final CreditCardRepository creditCardRepository;
    private final TransactionRepository transactionRepository;
    private final MsiInstallmentRepository msiInstallmentRepository;
    private final BudgetRepository budgetRepository;

    @Transactional(readOnly = true)
    public DashboardKpisResponse calculateDashboardKpis(String userId, String targetMonthYear) {
        YearMonth ym;
        if (targetMonthYear != null && !targetMonthYear.isBlank()) {
            try {
                ym = YearMonth.parse(targetMonthYear);
            } catch (Exception e) {
                ym = YearMonth.now();
            }
        } else {
            ym = YearMonth.now();
        }

        LocalDate startOfMonth = ym.atDay(1);
        LocalDate endOfMonth = ym.atEndOfMonth();

        // 1. Activos Totales (Suma de cuentas bancarias y efectivo)
        List<AccountEntity> accounts = accountRepository.findAllByUserId(userId);
        BigDecimal totalAssets = accounts.stream()
                .filter(a -> !"archived".equalsIgnoreCase(a.getStatus()))
                .map(AccountEntity::getCurrentBalance)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        totalAssets = MoneyUtils.normalize(totalAssets);

        // 2. Pasivos Totales y Líneas de Crédito (Aislamiento patrimonial estricto RN-08)
        List<CreditCardEntity> cards = creditCardRepository.findAllByUserId(userId);
        BigDecimal totalLiabilities = cards.stream()
                .filter(c -> !"archived".equalsIgnoreCase(c.getStatus()))
                .map(CreditCardEntity::getCurrentBalance)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        totalLiabilities = MoneyUtils.normalize(totalLiabilities);

        BigDecimal totalCreditLimit = cards.stream()
                .filter(c -> !"archived".equalsIgnoreCase(c.getStatus()))
                .map(CreditCardEntity::getCreditLimit)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        totalCreditLimit = MoneyUtils.normalize(totalCreditLimit);

        BigDecimal totalAvailableCredit = totalCreditLimit.subtract(totalLiabilities).max(BigDecimal.ZERO);

        // 3. Patrimonio Neto (Activos - Pasivos)
        BigDecimal netWorth = totalAssets.subtract(totalLiabilities);

        // 4. Ingresos y Gastos del Mes
        List<TransactionEntity> monthTxs = transactionRepository.findByUserIdAndDateBetween(userId, startOfMonth, endOfMonth);

        BigDecimal monthIncome = monthTxs.stream()
                .filter(tx -> "income".equalsIgnoreCase(tx.getType()) && "completed".equalsIgnoreCase(tx.getStatus()))
                .map(TransactionEntity::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        monthIncome = MoneyUtils.normalize(monthIncome);

        BigDecimal monthExpense = monthTxs.stream()
                .filter(tx -> ("expense".equalsIgnoreCase(tx.getType()) || "msi_purchase".equalsIgnoreCase(tx.getType()))
                        && "completed".equalsIgnoreCase(tx.getStatus()))
                .map(TransactionEntity::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        monthExpense = MoneyUtils.normalize(monthExpense);

        // 5. Ahorro Neto y Tasa de Ahorro
        BigDecimal monthNetSavings = monthIncome.subtract(monthExpense);
        BigDecimal savingsRate = BigDecimal.ZERO;
        if (monthIncome.compareTo(BigDecimal.ZERO) > 0) {
            savingsRate = monthNetSavings.multiply(BigDecimal.valueOf(100))
                    .divide(monthIncome, 2, RoundingMode.HALF_UP);
        }

        // 6. Cuotas MSI Comprometidas en el Mes
        List<MsiInstallmentEntity> pendingMsi = msiInstallmentRepository.findByUserIdAndStatusOrderByEstimatedDateAsc(userId, "futura");
        BigDecimal upcomingMsiAmount = pendingMsi.stream()
                .filter(i -> !i.getEstimatedDate().isBefore(startOfMonth) && !i.getEstimatedDate().isAfter(endOfMonth))
                .map(MsiInstallmentEntity::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        upcomingMsiAmount = MoneyUtils.normalize(upcomingMsiAmount);

        // 7. Utilización de Crédito Global
        BigDecimal creditUtilizationRate = BigDecimal.ZERO;
        if (totalCreditLimit.compareTo(BigDecimal.ZERO) > 0) {
            creditUtilizationRate = totalLiabilities.multiply(BigDecimal.valueOf(100))
                    .divide(totalCreditLimit, 2, RoundingMode.HALF_UP);
        }

        // 8. Presupuestos y Capacidad de Gasto Seguro (Safe to Spend)
        List<BudgetEntity> budgets = budgetRepository.findByUserIdAndMonthYear(userId, ym.toString());
        BigDecimal totalBudgetLimit = budgets.stream()
                .map(BudgetEntity::getLimitAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        totalBudgetLimit = MoneyUtils.normalize(totalBudgetLimit);

        // Safe to Spend = Activos líquidos - Compromisos inminentes (Cuotas MSI del mes)
        BigDecimal safeToSpend = totalAssets.subtract(upcomingMsiAmount).max(BigDecimal.ZERO);

        return DashboardKpisResponse.builder()
                .totalAssets(totalAssets)
                .totalLiabilities(totalLiabilities)
                .netWorth(netWorth)
                .totalAvailableCredit(totalAvailableCredit)
                .monthIncome(monthIncome)
                .monthExpense(monthExpense)
                .monthNetSavings(monthNetSavings)
                .savingsRate(savingsRate)
                .upcomingMsiAmount(upcomingMsiAmount)
                .creditUtilizationRate(creditUtilizationRate)
                .totalBudgetLimit(totalBudgetLimit)
                .safeToSpend(safeToSpend)
                .currentMonthYear(ym.toString())
                .calculationDate(LocalDate.now())
                .build();
    }
}
