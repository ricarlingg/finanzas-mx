package com.finanzasmx.accounts;

import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.sync.IdempotentExecutionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/accounts", "/api/accounts"})
@RequiredArgsConstructor
public class AccountController {

    private final AccountService accountService;
    private final IdempotentExecutionService idempotentExecutionService;

    @GetMapping
    public ResponseEntity<List<AccountResponse>> listAccounts(
        @AuthenticationPrincipal UserEntity user,
        @RequestParam(name = "include_archived", defaultValue = "false") boolean includeArchived
    ) {
        List<AccountResponse> accounts = accountService.listAccounts(user.getId(), includeArchived);
        return ResponseEntity.ok(accounts);
    }

    @PostMapping
    public ResponseEntity<AccountResponse> createAccount(
        @AuthenticationPrincipal UserEntity user,
        @Valid @RequestBody CreateAccountRequest request
    ) {
        AccountResponse response = accountService.createAccount(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AccountResponse> getAccount(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id
    ) {
        AccountResponse response = accountService.getAccount(user.getId(), id);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/reconcile")
    public ResponseEntity<?> reconcileAccount(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id,
        @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey,
        @Valid @RequestBody ReconcileAccountRequest request
    ) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String endpoint = "/api/v1/accounts/" + id + "/reconcile";
        String requestHash = idempotentExecutionService.computeRequestHash("POST", endpoint, id, request);
        return idempotentExecutionService.executeHttp(
            user.getId(),
            endpoint,
            idempotencyKey,
            requestHash,
            HttpStatus.OK,
            () -> accountService.reconcile(user.getId(), id, request)
        );
    }
}
