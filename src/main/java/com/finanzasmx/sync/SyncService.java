package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.accounts.AccountResponse;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.cards.CreditCardResponse;
import com.finanzasmx.transactions.CategoryRepository;
import com.finanzasmx.transactions.CategoryResponse;
import com.finanzasmx.transactions.CreateExpenseRequest;
import com.finanzasmx.transactions.ExpenseResponse;
import com.finanzasmx.transactions.ExpenseService;
import com.finanzasmx.transactions.TransactionRepository;
import com.finanzasmx.transactions.TransactionResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class SyncService {

    private final ExpenseService expenseService;
    private final IdempotentExecutionService idempotentExecutionService;
    private final AccountRepository accountRepository;
    private final CreditCardRepository creditCardRepository;
    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;
    private final ObjectMapper objectMapper;

    public SyncBatchResponse processBatch(String userId, SyncBatchRequest request) {
        OffsetDateTime now = OffsetDateTime.now();
        List<MutationResult> results = new ArrayList<>();

        for (MutationItem mutation : request.mutations()) {
            try {
                if ("transaction".equalsIgnoreCase(mutation.entityName())
                        && "CREATE".equalsIgnoreCase(mutation.operationType())) {
                    CreateExpenseRequest expenseReq = objectMapper.treeToValue(mutation.payload(), CreateExpenseRequest.class);
                    String reqHash = idempotentExecutionService.computeRequestHash(
                        "SYNC_BATCH", mutation.entityName(), mutation.operationType(), expenseReq
                    );
                    IdempotentExecutionService.ExecutionResult<ExpenseResponse> exec =
                        idempotentExecutionService.executeDomain(
                            userId,
                            "/api/v1/sync/batch",
                            mutation.idempotencyKey(),
                            reqHash,
                            200,
                            () -> expenseService.createExpense(userId, expenseReq)
                        );
                    ExpenseResponse expenseRes = exec.domainResult();
                    if (expenseRes == null && exec.jsonBody() != null && !exec.jsonBody().isBlank()) {
                        expenseRes = objectMapper.readValue(exec.jsonBody(), ExpenseResponse.class);
                    }
                    results.add(new MutationResult(
                        mutation.mutationId(),
                        exec.replayed() ? "IDEMPOTENT_REPLAY" : "APPLIED",
                        expenseRes != null ? expenseRes.clientTxId() : expenseReq.clientTxId(),
                        expenseRes != null ? expenseRes.id() : null,
                        null
                    ));
                } else {
                    results.add(new MutationResult(
                        mutation.mutationId(),
                        "REJECTED",
                        null,
                        null,
                        "Entidad u operación no soportada en el lote: " + mutation.entityName() + "/" + mutation.operationType()
                    ));
                }

            } catch (Exception e) {
                log.warn("Error procesando mutación sync {}: {}", mutation.mutationId(), e.getMessage());
                results.add(new MutationResult(
                    mutation.mutationId(),
                    "REJECTED",
                    null,
                    null,
                    e.getMessage()
                ));
            }
        }

        return new SyncBatchResponse(now, now, results);
    }

    @Transactional(readOnly = true)
    public SyncPullResponse pullChanges(String userId, OffsetDateTime sinceTimestamp) {
        OffsetDateTime now = OffsetDateTime.now();

        List<AccountResponse> accounts = accountRepository.findAllByUserId(userId).stream()
            .map(AccountResponse::fromEntity)
            .toList();

        List<CreditCardResponse> cards = creditCardRepository.findAllByUserId(userId).stream()
            .map(CreditCardResponse::fromEntity)
            .toList();

        List<CategoryResponse> categories = categoryRepository.findAllByUserId(userId).stream()
            .map(CategoryResponse::fromEntity)
            .toList();

        List<TransactionResponse> transactions = transactionRepository.findAllByUserId(userId).stream()
            .map(TransactionResponse::fromEntity)
            .toList();

        return new SyncPullResponse(
            now,
            accounts,
            cards,
            categories,
            transactions,
            Collections.emptyList()
        );
    }
}
