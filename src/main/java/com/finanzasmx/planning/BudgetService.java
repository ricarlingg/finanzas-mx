package com.finanzasmx.planning;

import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import com.finanzasmx.transactions.CategoryEntity;
import com.finanzasmx.transactions.CategoryRepository;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BudgetService {

    private final BudgetRepository budgetRepository;
    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;

    @Transactional
    public BudgetResponse createBudget(String userId, CreateBudgetRequest request) {
        BigDecimal limit = MoneyUtils.normalize(request.getLimitAmount());
        if (limit.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("El límite de presupuesto debe ser mayor a cero");
        }

        CategoryEntity category = categoryRepository.findByIdAndUserId(request.getCategoryId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Categoría no encontrada: " + request.getCategoryId()));

        // Validar formato YYYY-MM
        YearMonth ym;
        try {
            ym = YearMonth.parse(request.getMonthYear());
        } catch (DateTimeParseException e) {
            throw new BusinessException("Formato de mes y año inválido: " + request.getMonthYear() + ". Use YYYY-MM");
        }

        // Si ya existe un presupuesto para esta categoría y mes, se actualiza el límite
        BudgetEntity budget = budgetRepository.findByUserIdAndCategoryIdAndMonthYear(userId, category.getId(), request.getMonthYear())
                .orElseGet(() -> BudgetEntity.builder()
                        .id("bdg_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24))
                        .userId(userId)
                        .categoryId(category.getId())
                        .period("mensual")
                        .monthYear(request.getMonthYear())
                        .status("active")
                        .build());

        budget.setName(request.getName());
        budget.setLimitAmount(limit);
        budgetRepository.save(budget);

        BigDecimal spent = calculateSpentForCategoryAndMonth(userId, category.getId(), ym);
        return BudgetResponse.from(budget, category.getName(), spent);
    }

    @Transactional(readOnly = true)
    public List<BudgetResponse> listBudgets(String userId, String monthYear) {
        YearMonth ym;
        if (monthYear == null || monthYear.isBlank()) {
            ym = YearMonth.now();
        } else {
            try {
                ym = YearMonth.parse(monthYear);
            } catch (DateTimeParseException e) {
                ym = YearMonth.now();
            }
        }

        String searchMonth = ym.toString();
        List<BudgetEntity> budgets = budgetRepository.findByUserIdAndMonthYear(userId, searchMonth);

        final YearMonth targetYm = ym;
        return budgets.stream()
                .map(b -> {
                    String catName = categoryRepository.findById(b.getCategoryId())
                            .map(CategoryEntity::getName).orElse("Sin categoría");
                    BigDecimal spent = calculateSpentForCategoryAndMonth(userId, b.getCategoryId(), targetYm);
                    return BudgetResponse.from(b, catName, spent);
                })
                .collect(Collectors.toList());
    }

    private BigDecimal calculateSpentForCategoryAndMonth(String userId, String categoryId, YearMonth ym) {
        LocalDate start = ym.atDay(1);
        LocalDate end = ym.atEndOfMonth();

        List<TransactionEntity> expenses = transactionRepository.findByUserIdAndCategoryIdAndDateBetween(userId, categoryId, start, end);

        return expenses.stream()
                .filter(tx -> "expense".equalsIgnoreCase(tx.getType()) && "completed".equalsIgnoreCase(tx.getStatus()))
                .map(TransactionEntity::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
