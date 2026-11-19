package com.finanzasmx.msi;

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
@RequestMapping({"/api/v1/msi", "/api/msi"})
@RequiredArgsConstructor
@Tag(name = "Meses Sin Intereses (MSI)", description = "Gestión de compras a plazos sin intereses y calendario de amortización")
public class MsiController {

    private final MsiService msiService;

    @PostMapping("/purchases")
    @Operation(summary = "Registrar compra a MSI", description = "Genera el plan de cuotas exacto con absorción de redondeo en la última cuota y bloquea línea de crédito")
    public ResponseEntity<MsiPurchaseResponse> createMsiPurchase(
            @AuthenticationPrincipal UserEntity user,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody CreateMsiPurchaseRequest request) {
        MsiPurchaseResponse response = msiService.createMsiPurchase(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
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
            @RequestParam(required = false) String cardId) {
        return ResponseEntity.ok(msiService.listPendingInstallments(user.getId(), cardId));
    }
}
