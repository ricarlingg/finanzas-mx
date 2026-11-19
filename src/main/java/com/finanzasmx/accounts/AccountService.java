package com.finanzasmx.accounts;

import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccountService {

    private final AccountRepository accountRepository;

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
            .createdAt(OffsetDateTime.now())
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
}
