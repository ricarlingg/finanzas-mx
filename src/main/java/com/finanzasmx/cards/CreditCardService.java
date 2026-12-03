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

    private static final java.util.regex.Pattern EMBEDDED_PAN_PATTERN =
        java.util.regex.Pattern.compile(".*(?:\\d[\\s-]?){15,16}.*");

    @Transactional
    public CreditCardResponse createCard(String userId, CreateCreditCardRequest request) {
        if (request.extraFields() != null && !request.extraFields().isEmpty()) {
            for (String key : request.extraFields().keySet()) {
                String lower = key.toLowerCase();
                if (lower.equals("cvv") || lower.equals("cvc") || lower.equals("nip") || lower.equals("pin")
                    || lower.equals("pan") || lower.equals("card_number") || lower.equals("numero_tarjeta")
                    || lower.equals("bank_password") || lower.equals("security_code")) {
                    throw new BusinessException(
                        "Por seguridad bancaria (RN-CRD-04) no se permite enviar ni almacenar el campo '" + key + "'",
                        org.springframework.http.HttpStatus.BAD_REQUEST,
                        "FIN_SEC_CRD_004"
                    );
                }
            }
            throw new BusinessException(
                "Campos no permitidos en creación de tarjeta: " + String.join(", ", request.extraFields().keySet()),
                org.springframework.http.HttpStatus.BAD_REQUEST,
                "FIN_REQ_UNKNOWN_FIELD"
            );
        }
        if (request.lastFour() != null && request.lastFour().length() > 4) {
            throw new BusinessException(
                "Violación de seguridad bancaria RN-CRD-04: Prohibido almacenar PAN (>4 dígitos)",
                org.springframework.http.HttpStatus.BAD_REQUEST,
                "FIN_SEC_CRD_004"
            );
        }
        if (containsEmbeddedPan(request.bank()) || containsEmbeddedPan(request.name()) || containsEmbeddedPan(request.lastFour())) {
            throw new BusinessException(
                "Violación de seguridad bancaria RN-CRD-04: Detectado posible número de tarjeta completo (PAN)",
                org.springframework.http.HttpStatus.BAD_REQUEST,
                "FIN_SEC_CRD_004"
            );
        }

        BigDecimal creditLimit = MoneyUtils.parse(request.creditLimit());
        if (creditLimit.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("El límite de crédito debe ser mayor a cero");
        }
        BigDecimal initialBalance = MoneyUtils.parse(request.initialBalance());
        if (initialBalance.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException("El saldo inicial de la tarjeta no puede ser negativo");
        }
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

    private boolean containsEmbeddedPan(String text) {
        return text != null && EMBEDDED_PAN_PATTERN.matcher(text).matches();
    }

    @Transactional(readOnly = true)
    public CreditCardResponse getCard(String userId, String cardId) {
        CreditCardEntity card = creditCardRepository.findByIdAndUserId(cardId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + cardId));
        return CreditCardResponse.fromEntity(card);
    }

    @Transactional(readOnly = true)
    public java.util.Map<String, Object> getStatement(String userId, String cardId) {
        CreditCardEntity card = creditCardRepository.findByIdAndUserId(cardId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + cardId));

        java.time.LocalDate today = java.time.LocalDate.now();
        int cutDay = Math.max(1, Math.min(31, card.getCutDay() != null ? card.getCutDay() : 15));
        java.time.YearMonth currentYm = java.time.YearMonth.from(today);
        java.time.LocalDate cutThisMonth = currentYm.atDay(Math.min(cutDay, currentYm.lengthOfMonth()));
        java.time.LocalDate nextCutDate = today.isAfter(cutThisMonth)
            ? currentYm.plusMonths(1).atDay(Math.min(cutDay, currentYm.plusMonths(1).lengthOfMonth()))
            : cutThisMonth;
        java.time.LocalDate paymentDueDate = nextCutDate.plusDays(20);

        return java.util.Map.of(
            "card_id", card.getId(),
            "card_name", card.getName(),
            "cut_day", cutDay,
            "next_cut_date", nextCutDate,
            "payment_due_date", paymentDueDate,
            "current_balance", MoneyUtils.format(card.getCurrentBalance()),
            "available_credit", MoneyUtils.format(card.getAvailableCredit()),
            "credit_limit", MoneyUtils.format(card.getCreditLimit())
        );
    }
}
