package com.finanzasmx.msi;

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
@RequestMapping({"/api/v1/msi", "/api/msi"})
@RequiredArgsConstructor
@Tag(name = "Meses Sin Intereses (MSI)", description = "Gestión de compras a plazos sin intereses y calendario de amortización")
public class MsiController {

    private final MsiService msiService;
    private final IdempotentExecutionService idempotentExecutionService;

    @PostMapping("/purchases")
    @Operation(summary = "Registrar compra a MSI", description = "Genera el plan de cuotas exacto con absorción de redondeo en la última cuota y bloquea línea de crédito")
    public ResponseEntity<?> createMsiPurchase(
            @AuthenticationPrincipal UserEntity user,
            @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey,
            @Valid @RequestBody CreateMsiPurchaseRequest request) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String requestHash = idempotentExecutionService.computeRequestHash("POST", "/api/v1/msi/purchases", request);
        return idempotentExecutionService.executeHttp(
            user.getId(),
            "/api/v1/msi/purchases",
            idempotencyKey,
            requestHash,
            HttpStatus.CREATED,
            () -> msiService.createMsiPurchase(user.getId(), request)
        );
    }

    @PostMapping("/purchases/{purchaseId}/early-payoff")
    @Operation(summary = "Liquidar anticipadamente compra MSI", description = "Liquida las cuotas pendientes debitando de una cuenta bancaria real y liberando la deuda")
    public ResponseEntity<?> earlyPayoff(
            @AuthenticationPrincipal UserEntity user,
            @PathVariable String purchaseId,
            @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey,
            @Valid @RequestBody EarlyPayoffMsiRequest request) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String endpoint = "/api/v1/msi/purchases/" + purchaseId + "/early-payoff";
        String requestHash = idempotentExecutionService.computeRequestHash("POST", endpoint, purchaseId, request);
        return idempotentExecutionService.executeHttp(
            user.getId(),
            endpoint,
            idempotencyKey,
            requestHash,
            HttpStatus.OK,
            () -> msiService.earlyPayoff(user.getId(), purchaseId, request)
        );
    }

    @GetMapping("/purchases")
    @Operation(summary = "Listar compras MSI", description = "Consulta todas las compras MSI del usuario con sus cuotas")
    public ResponseEntity<List<MsiPurchaseResponse>> listPurchases(
            @AuthenticationPrincipal UserEntity user) {
        return ResponseEntity.ok(msiService.listPurchases(user.getId()));
    }

    @GetMapping("/installments/pending")
    @Operation(summary = "Listar cuotas pendientes", description = "Consulta las cuotas de MSI pendientes de facturar/liquidar")
    public ResponseEntity<List<MsiInstallmentResponse>> listPendingInstallments(
            @AuthenticationPrincipal UserEntity user,
            @RequestParam(name = "card_id", required = false) String cardId) {
        return ResponseEntity.ok(msiService.listPendingInstallments(user.getId(), cardId));
    }
}
