package com.finanzasmx.accounts;

import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccountService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    @Transactional(readOnly = true)
    public List<AccountResponse> listAccounts(String userId, boolean includeArchived) {
        List<AccountEntity> accounts = includeArchived
            ? accountRepository.findAllByUserId(userId)
            : accountRepository.findAllByUserIdAndStatus(userId, "active");

        return accounts.stream().map(AccountResponse::fromEntity).toList();
    }

    @Transactional
    public AccountResponse createAccount(String userId, CreateAccountRequest request) {
        BigDecimal initialBalance = MoneyUtils.parse(request.initialBalance());
        String accountId = "acc_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);

        AccountEntity account = AccountEntity.builder()
            .id(accountId)
            .userId(userId)
            .name(request.name())
            .accountType(request.accountType())
            .currentBalance(initialBalance)
            .status("active")
            .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
            .build();

        accountRepository.save(account);
        return AccountResponse.fromEntity(account);
    }

    @Transactional(readOnly = true)
    public AccountResponse getAccount(String userId, String accountId) {
        AccountEntity account = accountRepository.findByIdAndUserId(accountId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + accountId));
        return AccountResponse.fromEntity(account);
    }

    @Transactional
    public AccountResponse reconcile(String userId, String accountId, ReconcileAccountRequest request) {
        AccountEntity account = accountRepository.findByIdAndUserIdForUpdate(accountId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + accountId));

        BigDecimal target = MoneyUtils.normalize(request.realBalance());
        BigDecimal current = MoneyUtils.normalize(account.getCurrentBalance());
        BigDecimal delta = MoneyUtils.normalize(target.subtract(current));

        if (delta.compareTo(BigDecimal.ZERO) != 0) {
            boolean isPositive = delta.compareTo(BigDecimal.ZERO) > 0;
            TransactionEntity adj = TransactionEntity.builder()
                .id("tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20))
                .userId(userId)
                .accountId(account.getId())
                .categoryId(null)
                .type(isPositive ? "income" : "expense")
                .amount(delta.abs())
                .description(request.notes() != null && !request.notes().isBlank()
                    ? "Conciliación bancaria: " + request.notes()
                    : "Ajuste por conciliación bancaria")
                .merchant("Conciliación")
                .paymentMethod(account.getAccountType().toLowerCase())
                .date(LocalDate.now())
                .status("completed")
                .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
                .build();
            transactionRepository.save(adj);
            account.setCurrentBalance(target);
            accountRepository.save(account);
        }
        return AccountResponse.fromEntity(account);
    }

    /**
     * RN-ACC-01: Recalcula el saldo determinista a partir de un saldo base + movimientos completed.
     */
    @Transactional(readOnly = true)
    public BigDecimal computeNetCompletedFlow(String userId, String accountId) {
        return transactionRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream()
            .filter(t -> accountId.equals(t.getAccountId()) && "completed".equalsIgnoreCase(t.getStatus()))
            .map(t -> switch (t.getType().toLowerCase()) {
                case "income", "transfer_in" -> t.getAmount();
                case "expense", "transfer_out", "card_payment" -> t.getAmount().negate();
                default -> BigDecimal.ZERO;
            })
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
