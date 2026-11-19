package com.finanzasmx.transactions;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.sync.IdempotencyRecordEntity;
import com.finanzasmx.sync.IdempotencyService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/expenses", "/api/expenses"})
@RequiredArgsConstructor
public class ExpenseController {

    private final ExpenseService expenseService;
    private final IdempotencyService idempotencyService;
    private final ObjectMapper objectMapper;

    @PostMapping
    public ResponseEntity<?> createExpense(
        @AuthenticationPrincipal UserEntity user,
        @RequestHeader(value = "Idempotency-Key", required = false) UUID idempotencyKey,
        @Valid @RequestBody CreateExpenseRequest request
    ) throws JsonProcessingException {

        if (idempotencyKey != null) {
            Optional<IdempotencyRecordEntity> cachedRecord = idempotencyService.findValidRecord(idempotencyKey, user.getId());
            if (cachedRecord.isPresent()) {
                IdempotencyRecordEntity record = cachedRecord.get();
                return ResponseEntity.status(record.getResponseStatus())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(record.getResponseBody());
            }
        }

        ExpenseResponse response = expenseService.createExpense(user.getId(), request);

        if (idempotencyKey != null) {
            String jsonBody = objectMapper.writeValueAsString(response);
            idempotencyService.saveRecord(
                idempotencyKey,
                user.getId(),
                "/api/v1/expenses",
                HttpStatus.CREATED.value(),
                jsonBody
            );
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
