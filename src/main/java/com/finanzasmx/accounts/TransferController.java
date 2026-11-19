package com.finanzasmx.accounts;

import com.finanzasmx.auth.UserEntity;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/v1/transfers", "/api/transfers", "/api/accounts/transfer"})
@RequiredArgsConstructor
@Tag(name = "Transferencias", description = "Operaciones de traspaso de fondos entre cuentas propias")
public class TransferController {

    private final TransferService transferService;

    @PostMapping
    @Operation(summary = "Ejecutar transferencia", description = "Transfiere fondos de una cuenta propia a otra sin alterar el presupuesto de gasto")
    public ResponseEntity<TransferResponse> executeTransfer(
            @AuthenticationPrincipal UserEntity user,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody CreateTransferRequest request) {
        TransferResponse response = transferService.executeTransfer(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    @Operation(summary = "Listar transferencias", description = "Consulta el historial de transferencias realizadas")
    public ResponseEntity<List<TransferResponse>> listTransfers(
            @AuthenticationPrincipal UserEntity user) {
        return ResponseEntity.ok(transferService.listTransfers(user.getId()));
    }
}
