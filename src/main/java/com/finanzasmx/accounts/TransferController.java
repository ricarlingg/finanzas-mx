package com.finanzasmx.accounts;

import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.sync.IdempotentExecutionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/transfers", "/api/transfers", "/api/accounts/transfer"})
@RequiredArgsConstructor
@Tag(name = "Transferencias", description = "Operaciones de traspaso de fondos entre cuentas propias")
public class TransferController {

    private final TransferService transferService;
    private final IdempotentExecutionService idempotentExecutionService;

    @PostMapping
    @Operation(summary = "Ejecutar transferencia", description = "Transfiere fondos de una cuenta propia a otra sin alterar el presupuesto de gasto")
    public ResponseEntity<?> executeTransfer(
            @AuthenticationPrincipal UserEntity user,
            @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey,
            @Valid @RequestBody CreateTransferRequest request) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String requestHash = idempotentExecutionService.computeRequestHash("POST", "/api/v1/transfers", request);
        return idempotentExecutionService.executeHttp(
            user.getId(),
            "/api/v1/transfers",
            idempotencyKey,
            requestHash,
            HttpStatus.CREATED,
            () -> transferService.executeTransfer(user.getId(), request)
        );
    }

    @GetMapping
    @Operation(summary = "Listar transferencias", description = "Consulta el historial de transferencias realizadas")
    public ResponseEntity<List<TransferResponse>> listTransfers(
            @AuthenticationPrincipal UserEntity user) {
        return ResponseEntity.ok(transferService.listTransfers(user.getId()));
    }
}
