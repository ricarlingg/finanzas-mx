package com.finanzasmx.incomes;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class IncomeService {

    private final IncomeRuleRepository incomeRuleRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    @Transactional
    public IncomeRuleResponse createIncomeRule(String userId, CreateIncomeRuleRequest request) {
        AccountEntity account = accountRepository.findByIdAndUserId(request.accountId(), userId)
            .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + request.accountId()));

        BigDecimal amount = MoneyUtils.normalize(request.amount());
        String ruleId = "inc_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        IncomeRuleEntity rule = IncomeRuleEntity.builder()
            .id(ruleId)
            .userId(userId)
            .accountId(account.getId())
            .categoryId(request.categoryId())
            .name(request.name().trim())
            .amount(amount)
            .frequency(request.frequency())
            .startDate(request.startDate())
            .nextGenerationDate(request.startDate())
            .status("active")
            .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
            .build();

        incomeRuleRepository.save(rule);
        int generated = extendRolling12Months(rule);
        return IncomeRuleResponse.fromEntity(rule, generated);
    }

    @Transactional(readOnly = true)
    public List<IncomeRuleResponse> listRules(String userId) {
        return incomeRuleRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream()
            .map(r -> IncomeRuleResponse.fromEntity(r, 0))
            .toList();
    }

    @Scheduled(cron = "0 0 2 1 * *")
    @Transactional
    public void extendAllActiveRulesRollingWindow() {
        for (IncomeRuleEntity rule : incomeRuleRepository.findAllByStatusAndDeletedAtIsNull("active")) {
            extendRolling12Months(rule);
        }
    }

    public int extendRolling12Months(IncomeRuleEntity rule) {
        LocalDate horizon = LocalDate.now().plusMonths(12);
        LocalDate cursor = rule.getNextGenerationDate();
        List<TransactionEntity> scheduled = new ArrayList<>();

        while (!cursor.isAfter(horizon)) {
            scheduled.add(TransactionEntity.builder()
                .id("tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20))
                .userId(rule.getUserId())
                .accountId(rule.getAccountId())
                .categoryId(rule.getCategoryId())
                .incomeRuleId(rule.getId())
                .type("income")
                .amount(rule.getAmount())
                .description(rule.getName())
                .merchant("Nómina / Ingreso")
                .paymentMethod("transferencia")
                .date(cursor)
                .status("scheduled")
                .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
                .build());
            cursor = nextDate(rule.getFrequency(), cursor);
        }

        if (!scheduled.isEmpty()) {
            transactionRepository.saveAll(scheduled);
            rule.setNextGenerationDate(cursor);
            incomeRuleRepository.save(rule);
        }
        return scheduled.size();
    }

    private LocalDate nextDate(String frequency, LocalDate current) {
        if ("catorcenal".equals(frequency)) {
            return current.plusDays(14);
        }
        if ("mensual".equals(frequency)) {
            return current.plusMonths(1);
        }
        // quincenal_15_ultimo: día 15 y último día del mes calendario mexicano
        YearMonth ym = YearMonth.from(current);
        if (current.getDayOfMonth() < 15) {
            return ym.atDay(15);
        }
        if (current.getDayOfMonth() < ym.lengthOfMonth()) {
            return ym.atEndOfMonth();
        }
        return ym.plusMonths(1).atDay(15);
    }
}
