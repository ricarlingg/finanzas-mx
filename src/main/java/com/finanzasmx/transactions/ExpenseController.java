package com.finanzasmx.transactions;

import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.sync.IdempotentExecutionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/expenses", "/api/expenses"})
@RequiredArgsConstructor
public class ExpenseController {

    private final ExpenseService expenseService;
    private final IdempotentExecutionService idempotentExecutionService;

    @PostMapping
    public ResponseEntity<?> createExpense(
        @AuthenticationPrincipal UserEntity user,
        @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey,
        @Valid @RequestBody CreateExpenseRequest request
    ) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String requestHash = idempotentExecutionService.computeRequestHash("POST", "/api/v1/expenses", request);

        return idempotentExecutionService.executeHttp(
            user.getId(),
            "/api/v1/expenses",
            idempotencyKey,
            requestHash,
            HttpStatus.CREATED,
            () -> expenseService.createExpense(user.getId(), request)
        );
    }
}
