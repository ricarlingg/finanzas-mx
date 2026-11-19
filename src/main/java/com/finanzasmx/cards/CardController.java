package com.finanzasmx.cards;

import com.finanzasmx.auth.UserEntity;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/cards")
@RequiredArgsConstructor
public class CardController {

    private final CreditCardService creditCardService;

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
}
