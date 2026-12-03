package com.finanzasmx.cards;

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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/cards", "/api/cards"})
@RequiredArgsConstructor
public class CardController {

    private final CreditCardService creditCardService;
    private final CardPaymentService cardPaymentService;
    private final IdempotentExecutionService idempotentExecutionService;

    @GetMapping
    public ResponseEntity<List<CreditCardResponse>> listCards(@AuthenticationPrincipal UserEntity user) {
        List<CreditCardResponse> cards = creditCardService.listCards(user.getId());
        return ResponseEntity.ok(cards);
    }

    @PostMapping
    public ResponseEntity<CreditCardResponse> createCard(
        @AuthenticationPrincipal UserEntity user,
        @Valid @RequestBody CreateCreditCardRequest request
    ) {
        CreditCardResponse response = creditCardService.createCard(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<CreditCardResponse> getCard(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id
    ) {
        CreditCardResponse response = creditCardService.getCard(user.getId(), id);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{cardId}/payments")
    public ResponseEntity<?> executePayment(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String cardId,
        @RequestHeader(value = "Idempotency-Key", required = false) String rawIdempotencyKey,
        @Valid @RequestBody CreatePaymentRequest request
    ) {
        UUID idempotencyKey = idempotentExecutionService.parseIdempotencyKey(rawIdempotencyKey);
        String endpoint = "/api/v1/cards/" + cardId + "/payments";
        String requestHash = idempotentExecutionService.computeRequestHash("POST", endpoint, cardId, request);
        return idempotentExecutionService.executeHttp(
            user.getId(),
            endpoint,
            idempotencyKey,
            requestHash,
            HttpStatus.CREATED,
            () -> cardPaymentService.executePayment(user.getId(), cardId, request)
        );
    }

    @GetMapping("/{cardId}/payments")
    public ResponseEntity<List<PaymentResponse>> listPayments(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String cardId
    ) {
        List<PaymentResponse> payments = cardPaymentService.listPayments(user.getId(), cardId);
        return ResponseEntity.ok(payments);
    }

    @GetMapping("/{id}/statement")
    public ResponseEntity<java.util.Map<String, Object>> getStatement(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id
    ) {
        return ResponseEntity.ok(creditCardService.getStatement(user.getId(), id));
    }
}
