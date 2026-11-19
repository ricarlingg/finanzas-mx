package com.finanzasmx.cards;

import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CreditCardService {

    private final CreditCardRepository creditCardRepository;

    @Transactional(readOnly = true)
    public List<CreditCardResponse> listCards(String userId) {
        return creditCardRepository.findAllByUserId(userId).stream()
            .map(CreditCardResponse::fromEntity)
            .toList();
    }

    @Transactional
    public CreditCardResponse createCard(String userId, CreateCreditCardRequest request) {
        if (request.lastFour() != null && request.lastFour().length() > 4) {
            throw new BusinessException("Violación de seguridad bancaria RN-CRD-04: Prohibido almacenar PAN (>4 dígitos)");
        }

        BigDecimal creditLimit = MoneyUtils.parse(request.creditLimit());
        BigDecimal initialBalance = MoneyUtils.parse(request.initialBalance());
        String cardId = "crd_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);

        CreditCardEntity card = CreditCardEntity.builder()
            .id(cardId)
            .userId(userId)
            .bank(request.bank())
            .name(request.name())
            .lastFour(request.lastFour() != null ? request.lastFour() : "")
            .creditLimit(creditLimit)
            .currentBalance(initialBalance)
            .cutDay(request.cutDay())
            .status("active")
            .createdAt(OffsetDateTime.now())
            .build();

        creditCardRepository.save(card);
        return CreditCardResponse.fromEntity(card);
    }

    @Transactional(readOnly = true)
    public CreditCardResponse getCard(String userId, String cardId) {
        CreditCardEntity card = creditCardRepository.findByIdAndUserId(cardId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + cardId));
        return CreditCardResponse.fromEntity(card);
    }
}
