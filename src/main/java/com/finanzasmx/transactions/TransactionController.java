package com.finanzasmx.transactions;

import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.sync.IdempotentExecutionService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/transactions", "/api/transactions"})
@RequiredArgsConstructor
public class TransactionController {

    private final TransactionService transactionService;
    private final IdempotentExecutionService idempotentExecutionService;

    @GetMapping
    public ResponseEntity<List<TransactionResponse>> listTransactions(
        @AuthenticationPrincipal UserEntity user,
        @RequestParam(name = "type", required = false) String type,
        @RequestParam(name = "category_id", required = false) String categoryId,
        @RequestParam(name = "account_id", required = false) String accountId,
        @RequestParam(name = "card_id", required = false) String cardId,
        @RequestParam(name = "status", required = false) String status,
        @RequestParam(name = "start_date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(name = "end_date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        return ResponseEntity.ok(transactionService.listTransactions(
            user.getId(), type, categoryId, accountId, cardId, status, startDate, endDate
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<TransactionResponse> getTransaction(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id
    ) {
        return ResponseEntity.ok(transactionService.getTransaction(user.getId(), id));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<?> cancelTransaction(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id,
        @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey
    ) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String endpoint = "/api/v1/transactions/" + id + "/cancel";
        String requestHash = idempotentExecutionService.computeRequestHash("POST", endpoint, id);
        return idempotentExecutionService.executeHttp(
            user.getId(),
            endpoint,
            idempotencyKey,
            requestHash,
            HttpStatus.OK,
            () -> transactionService.cancelTransaction(user.getId(), id)
        );
    }

    @PostMapping("/{id}/execute")
    public ResponseEntity<?> executeTransaction(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id,
        @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey
    ) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String endpoint = "/api/v1/transactions/" + id + "/execute";
        String requestHash = idempotentExecutionService.computeRequestHash("POST", endpoint, id);
        return idempotentExecutionService.executeHttp(
            user.getId(),
            endpoint,
            idempotencyKey,
            requestHash,
            HttpStatus.OK,
            () -> transactionService.executeScheduledTransaction(user.getId(), id)
        );
    }
}
