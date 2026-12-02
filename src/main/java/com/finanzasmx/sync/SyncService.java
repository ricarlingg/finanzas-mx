package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.accounts.AccountResponse;
import com.finanzasmx.accounts.AccountService;
import com.finanzasmx.accounts.CreateAccountRequest;
import com.finanzasmx.accounts.CreateTransferRequest;
import com.finanzasmx.accounts.TransferResponse;
import com.finanzasmx.accounts.TransferService;
import com.finanzasmx.auth.UserSessionRepository;
import com.finanzasmx.cards.CardPaymentService;
import com.finanzasmx.cards.CreatePaymentRequest;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.cards.CreditCardResponse;
import com.finanzasmx.cards.PaymentResponse;
import com.finanzasmx.common.ResourceNotFoundException;
import com.finanzasmx.msi.CreateMsiPurchaseRequest;
import com.finanzasmx.msi.MsiPurchaseResponse;
import com.finanzasmx.msi.MsiService;
import com.finanzasmx.transactions.CategoryRepository;
import com.finanzasmx.transactions.CategoryResponse;
import com.finanzasmx.transactions.CreateExpenseRequest;
import com.finanzasmx.transactions.ExpenseResponse;
import com.finanzasmx.transactions.ExpenseService;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import com.finanzasmx.transactions.TransactionResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class SyncService {

    private final ExpenseService expenseService;
    private final AccountService accountService;
    private final TransferService transferService;
    private final CardPaymentService cardPaymentService;
    private final MsiService msiService;
    private final IdempotentExecutionService idempotentExecutionService;
    private final AccountRepository accountRepository;
    private final CreditCardRepository creditCardRepository;
    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;
    private final UserSessionRepository userSessionRepository;
    private final ObjectMapper objectMapper;

    public SyncBatchResponse processBatch(String userId, SyncBatchRequest request) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<MutationResult> results = new ArrayList<>();
        Map<String, String> tempIdMap = new HashMap<>();

        for (MutationItem mutation : request.mutations()) {
            try {
                MutationResult result = executeSingleMutation(userId, mutation, tempIdMap);
                results.add(result);
            } catch (SyncConflictException conflictEx) {
                results.add(new MutationResult(
                    mutation.mutationId(),
                    "REQUIRES_RESOLUTION",
                    mutation.entityId(),
                    conflictEx.getCanonicalId(),
                    conflictEx.getMessage(),
                    conflictEx.getServerVersion(),
                    conflictEx.getServerState()
                ));
            } catch (Exception e) {
                log.warn("Error procesando mutación sync {}: {}", mutation.mutationId(), e.getMessage());
                results.add(new MutationResult(
                    mutation.mutationId(),
                    "REJECTED",
                    extractTemporaryId(mutation),
                    null,
                    e.getMessage(),
                    null,
                    null
                ));
            }
        }

        return new SyncBatchResponse(now, OffsetDateTime.now(ZoneOffset.UTC), results);
    }

    private MutationResult executeSingleMutation(String userId, MutationItem mutation, Map<String, String> tempIdMap) throws Exception {
        String entity = mutation.entityName().toLowerCase().trim();
        String op = mutation.operationType().toUpperCase().trim();
        JsonNode resolvedPayload = resolveReferences(mutation.payload(), tempIdMap);
        String reqHash = idempotentExecutionService.computeRequestHash(
            "SYNC_BATCH", entity, op, mutation.entityId(), mutation.baseVersion(), resolvedPayload
        );

        IdempotentExecutionService.ExecutionResult<BatchMutationPayload> exec =
            idempotentExecutionService.executeDomain(
                userId,
                "/api/v1/sync/batch",
                mutation.idempotencyKey(),
                reqHash,
                200,
                () -> applyDomainMutation(userId, entity, op, mutation, resolvedPayload)
            );

        BatchMutationPayload outcome = exec.domainResult();
        if (outcome == null && exec.jsonBody() != null && !exec.jsonBody().isBlank()) {
            outcome = objectMapper.readValue(exec.jsonBody(), BatchMutationPayload.class);
        }

        if (outcome != null && outcome.temporaryId() != null && outcome.canonicalId() != null) {
            tempIdMap.put(outcome.temporaryId(), outcome.canonicalId());
        }

        return new MutationResult(
            mutation.mutationId(),
            exec.replayed() ? "IDEMPOTENT_REPLAY" : "APPLIED",
            outcome != null ? outcome.temporaryId() : null,
            outcome != null ? outcome.canonicalId() : null,
            null,
            outcome != null ? outcome.serverVersion() : null,
            null
        );
    }

    private BatchMutationPayload applyDomainMutation(String userId, String entity, String op,
                                                     MutationItem mutation, JsonNode payload) {
        try {
            if ("transaction".equals(entity)) {
                return handleTransactionMutation(userId, op, mutation, payload);
            }
            if ("account".equals(entity)) {
                return handleAccountMutation(userId, op, mutation, payload);
            }
            if ("transfer".equals(entity) && "CREATE".equals(op)) {
                CreateTransferRequest req = objectMapper.treeToValue(payload, CreateTransferRequest.class);
                TransferResponse res = transferService.executeTransfer(userId, req);
                return new BatchMutationPayload(textOrNull(payload, "temporary_id"), res.getId(), 1L);
            }
            if ("payment".equals(entity) && "CREATE".equals(op)) {
                String cardId = textOrNull(payload, "card_id");
                if (cardId == null || cardId.isBlank()) {
                    throw new IllegalArgumentException("card_id es obligatorio para pagos en lote");
                }
                CreatePaymentRequest req = objectMapper.treeToValue(payload, CreatePaymentRequest.class);
                PaymentResponse res = cardPaymentService.executePayment(userId, cardId, req);
                return new BatchMutationPayload(textOrNull(payload, "temporary_id"), res.getId(), 1L);
            }
            if ("msi_purchase".equals(entity) && "CREATE".equals(op)) {
                CreateMsiPurchaseRequest req = objectMapper.treeToValue(payload, CreateMsiPurchaseRequest.class);
                MsiPurchaseResponse res = msiService.createMsiPurchase(userId, req);
                return new BatchMutationPayload(textOrNull(payload, "temporary_id"), res.getId(), 1L);
            }
            throw new IllegalArgumentException("Entidad u operación no soportada en el lote: " + entity + "/" + op);
        } catch (RuntimeException re) {
            throw re;
        } catch (Exception e) {
            throw new IllegalArgumentException("Payload inválido para " + entity + "/" + op + ": " + e.getMessage(), e);
        }
    }

    private BatchMutationPayload handleTransactionMutation(String userId, String op,
                                                             MutationItem mutation, JsonNode payload) throws Exception {
        if ("CREATE".equals(op)) {
            CreateExpenseRequest expenseReq = objectMapper.treeToValue(payload, CreateExpenseRequest.class);
            ExpenseResponse expenseRes = expenseService.createExpense(userId, expenseReq);
            return new BatchMutationPayload(expenseReq.clientTxId(), expenseRes.id(), 1L);
        }
        String targetId = resolveTargetId(mutation, payload);
        TransactionEntity tx = transactionRepository.findByIdAndUserId(targetId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada: " + targetId));
        if (mutation.baseVersion() != null && !mutation.baseVersion().equals(tx.getVersion())) {
            throw new SyncConflictException(
                "Conflicto de versión en transacción " + targetId,
                tx.getId(),
                tx.getVersion(),
                TransactionResponse.fromEntity(tx)
            );
        }
        if ("UPDATE".equals(op)) {
            if (payload != null) {
                if (payload.hasNonNull("description")) tx.setDescription(payload.get("description").asText());
                if (payload.hasNonNull("merchant")) tx.setMerchant(payload.get("merchant").asText());
                if (payload.has("category_id")) tx.setCategoryId(payload.get("category_id").isNull() ? null : payload.get("category_id").asText());
            }
            TransactionEntity saved = transactionRepository.saveAndFlush(tx);
            return new BatchMutationPayload(targetId, saved.getId(), saved.getVersion());
        }
        if ("DELETE".equals(op)) {
            tx.setDeletedAt(OffsetDateTime.now(ZoneOffset.UTC));
            tx.setStatus("cancelled");
            TransactionEntity saved = transactionRepository.saveAndFlush(tx);
            return new BatchMutationPayload(targetId, saved.getId(), saved.getVersion());
        }
        throw new IllegalArgumentException("Operación no soportada para transaction: " + op);
    }

    private BatchMutationPayload handleAccountMutation(String userId, String op,
                                                         MutationItem mutation, JsonNode payload) throws Exception {
        if ("CREATE".equals(op)) {
            CreateAccountRequest req = objectMapper.treeToValue(payload, CreateAccountRequest.class);
            AccountResponse res = accountService.createAccount(userId, req);
            return new BatchMutationPayload(textOrNull(payload, "temporary_id"), res.id(), res.version());
        }
        String targetId = resolveTargetId(mutation, payload);
        AccountEntity acc = accountRepository.findByIdAndUserId(targetId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + targetId));
        if (mutation.baseVersion() != null && !mutation.baseVersion().equals(acc.getVersion())) {
            throw new SyncConflictException(
                "Conflicto de versión en cuenta " + targetId,
                acc.getId(),
                acc.getVersion(),
                AccountResponse.fromEntity(acc)
            );
        }
        if ("UPDATE".equals(op)) {
            if (payload != null) {
                if (payload.hasNonNull("name")) acc.setName(payload.get("name").asText());
                if (payload.hasNonNull("status")) acc.setStatus(payload.get("status").asText());
            }
            AccountEntity saved = accountRepository.saveAndFlush(acc);
            return new BatchMutationPayload(targetId, saved.getId(), saved.getVersion());
        }
        if ("DELETE".equals(op)) {
            acc.setDeletedAt(OffsetDateTime.now(ZoneOffset.UTC));
            acc.setStatus("archived");
            AccountEntity saved = accountRepository.saveAndFlush(acc);
            return new BatchMutationPayload(targetId, saved.getId(), saved.getVersion());
        }
        throw new IllegalArgumentException("Operación no soportada para account: " + op);
    }

    private JsonNode resolveReferences(JsonNode payload, Map<String, String> tempIdMap) {
        if (payload == null || !payload.isObject() || tempIdMap.isEmpty()) {
            return payload;
        }
        ObjectNode copy = payload.deepCopy();
        for (String refField : List.of("account_id", "from_account_id", "to_account_id", "card_id", "category_id")) {
            if (copy.hasNonNull(refField)) {
                String raw = copy.get(refField).asText();
                if (tempIdMap.containsKey(raw)) {
                    copy.put(refField, tempIdMap.get(raw));
                }
            }
        }
        return copy;
    }

    private String resolveTargetId(MutationItem mutation, JsonNode payload) {
        if (mutation.entityId() != null && !mutation.entityId().isBlank()) {
            return mutation.entityId();
        }
        String fromPayload = textOrNull(payload, "id");
        if (fromPayload != null && !fromPayload.isBlank()) {
            return fromPayload;
        }
        throw new IllegalArgumentException("entity_id es obligatorio para operaciones UPDATE/DELETE");
    }

    private String extractTemporaryId(MutationItem mutation) {
        if (mutation.entityId() != null) return mutation.entityId();
        if (mutation.payload() != null && mutation.payload().hasNonNull("client_tx_id")) {
            return mutation.payload().get("client_tx_id").asText();
        }
        return textOrNull(mutation.payload(), "temporary_id");
    }

    private String textOrNull(JsonNode node, String field) {
        return (node != null && node.hasNonNull(field)) ? node.get(field).asText() : null;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public SyncPullResponse pullChanges(String userId, OffsetDateTime sinceTimestamp) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);

        if (sinceTimestamp == null) {
            return new SyncPullResponse(
                now,
                accountRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream().map(AccountResponse::fromEntity).toList(),
                creditCardRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream().map(CreditCardResponse::fromEntity).toList(),
                categoryRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream().map(CategoryResponse::fromEntity).toList(),
                transactionRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream().map(TransactionResponse::fromEntity).toList(),
                Collections.emptyList()
            );
        }

        List<TombstoneItem> tombstones = new ArrayList<>();
        accountRepository.findByUserIdAndDeletedAtGreaterThanEqual(userId, sinceTimestamp)
            .forEach(a -> tombstones.add(new TombstoneItem("account", a.getId(), a.getDeletedAt())));
        creditCardRepository.findByUserIdAndDeletedAtGreaterThanEqual(userId, sinceTimestamp)
            .forEach(c -> tombstones.add(new TombstoneItem("credit_card", c.getId(), c.getDeletedAt())));
        categoryRepository.findByUserIdAndDeletedAtGreaterThanEqual(userId, sinceTimestamp)
            .forEach(cat -> tombstones.add(new TombstoneItem("category", cat.getId(), cat.getDeletedAt())));
        transactionRepository.findByUserIdAndDeletedAtGreaterThanEqual(userId, sinceTimestamp)
            .forEach(tx -> tombstones.add(new TombstoneItem("transaction", tx.getId(), tx.getDeletedAt())));

        return new SyncPullResponse(
            now,
            accountRepository.findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(userId, sinceTimestamp)
                .stream().map(AccountResponse::fromEntity).toList(),
            creditCardRepository.findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(userId, sinceTimestamp)
                .stream().map(CreditCardResponse::fromEntity).toList(),
            categoryRepository.findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(userId, sinceTimestamp)
                .stream().map(CategoryResponse::fromEntity).toList(),
            transactionRepository.findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(userId, sinceTimestamp)
                .stream().map(TransactionResponse::fromEntity).toList(),
            tombstones
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSyncStatus(String userId) {
        long activeSessions = userSessionRepository.countByUserIdAndExpiresAtAfter(
            userId, OffsetDateTime.now(ZoneOffset.UTC)
        );
        return Map.of(
            "server_timestamp", OffsetDateTime.now(ZoneOffset.UTC),
            "status", "OPERATIONAL",
            "active_sessions_count", activeSessions
        );
    }

    public record BatchMutationPayload(String temporaryId, String canonicalId, Long serverVersion) {}

    public static class SyncConflictException extends RuntimeException {
        private final String canonicalId;
        private final Long serverVersion;
        private final Object serverState;

        public SyncConflictException(String message, String canonicalId, Long serverVersion, Object serverState) {
            super(message);
            this.canonicalId = canonicalId;
            this.serverVersion = serverVersion;
            this.serverState = serverState;
        }

        public String getCanonicalId() { return canonicalId; }
        public Long getServerVersion() { return serverVersion; }
        public Object getServerState() { return serverState; }
    }
}
