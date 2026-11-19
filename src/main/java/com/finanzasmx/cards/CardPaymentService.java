package com.finanzasmx.cards;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import com.finanzasmx.msi.MsiInstallmentEntity;
import com.finanzasmx.msi.MsiInstallmentRepository;
import com.finanzasmx.msi.MsiPurchaseEntity;
import com.finanzasmx.msi.MsiPurchaseRepository;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CardPaymentService {

    private final AccountRepository accountRepository;
    private final CreditCardRepository creditCardRepository;
    private final PaymentRepository paymentRepository;
    private final TransactionRepository transactionRepository;
    private final MsiInstallmentRepository msiInstallmentRepository;
    private final MsiPurchaseRepository msiPurchaseRepository;

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PaymentResponse executePayment(String userId, String cardId, CreatePaymentRequest request) {
        BigDecimal amount = MoneyUtils.normalize(request.getAmount());
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("El monto a pagar debe ser estrictamente mayor a cero");
        }

        AccountEntity account = accountRepository.findByIdAndUserId(request.getFromAccountId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta bancaria no encontrada: " + request.getFromAccountId()));

        CreditCardEntity card = creditCardRepository.findByIdAndUserId(cardId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + cardId));

        if (account.getCurrentBalance().compareTo(amount) < 0) {
            throw new BusinessException("Saldo insuficiente en la cuenta bancaria. Saldo actual: "
                    + MoneyUtils.format(account.getCurrentBalance()) + ", Solicitado: " + MoneyUtils.format(amount));
        }

        // 1. Débito a cuenta bancaria
        account.setCurrentBalance(account.getCurrentBalance().subtract(amount));
        accountRepository.save(account);

        // 2. Reducción de deuda en tarjeta (crédito disponible aumenta)
        BigDecimal newDebt = card.getCurrentBalance().subtract(amount);
        if (newDebt.compareTo(BigDecimal.ZERO) < 0) {
            newDebt = BigDecimal.ZERO;
        }
        card.setCurrentBalance(newDebt);
        creditCardRepository.save(card);

        BigDecimal availableCredit = card.getCreditLimit().subtract(card.getCurrentBalance());

        // 3. Registrar registro de pago
        String paymentId = "pay_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24);
        PaymentEntity payment = PaymentEntity.builder()
                .id(paymentId)
                .userId(userId)
                .fromAccountId(account.getId())
                .cardId(card.getId())
                .amount(amount)
                .paymentDate(request.getPaymentDate())
                .allocationType(request.getAllocationType() != null ? request.getAllocationType() : "saldo_actual")
                .status("completed")
                .createdAt(OffsetDateTime.now())
                .build();
        paymentRepository.save(payment);

        // 4. Registrar movimiento contable neutro en el libro mayor (sin categoría para evitar duplicidad de gasto)
        TransactionEntity tx = TransactionEntity.builder()
                .id("tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24))
                .userId(userId)
                .accountId(account.getId())
                .cardId(card.getId())
                .categoryId(null)
                .type("card_payment")
                .amount(amount)
                .description("Pago a tarjeta " + card.getName() + " (" + card.getBank() + ")")
                .paymentMethod("debito")
                .date(request.getPaymentDate())
                .status("completed")
                .createdAt(OffsetDateTime.now())
                .build();
        transactionRepository.save(tx);

        // 5. Conciliación automática FIFO de cuotas MSI (P-03)
        List<MsiInstallmentEntity> pendingInstallments = msiInstallmentRepository
                .findByUserIdAndCardIdAndStatusOrderByEstimatedDateAsc(userId, card.getId(), "futura");

        int reconciledCount = 0;
        BigDecimal remainingForMsi = amount;

        for (MsiInstallmentEntity inst : pendingInstallments) {
            if (remainingForMsi.compareTo(inst.getAmount()) >= 0) {
                inst.setStatus("pagada");
                inst.setPaymentDate(request.getPaymentDate());
                inst.setPaymentOrigin("card_statement_payment");
                inst.setNotes("Conciliado automáticamente en pago " + paymentId);
                msiInstallmentRepository.save(inst);

                remainingForMsi = remainingForMsi.subtract(inst.getAmount());
                reconciledCount++;

                // Verificar si se completó la compra padre
                List<MsiInstallmentEntity> allSiblings = msiInstallmentRepository
                        .findByMsiPurchaseIdOrderByInstallmentNumberAsc(inst.getMsiPurchaseId());
                boolean allPaid = allSiblings.stream().allMatch(s -> "pagada".equalsIgnoreCase(s.getStatus()));
                if (allPaid) {
                    msiPurchaseRepository.findById(inst.getMsiPurchaseId()).ifPresent(p -> {
                        p.setStatus("completed");
                        msiPurchaseRepository.save(p);
                    });
                }
            } else {
                break; // No cubre la cuota completa restante
            }
        }

        return PaymentResponse.from(payment, account.getCurrentBalance(), card.getCurrentBalance(),
                availableCredit, reconciledCount);
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> listPayments(String userId, String cardId) {
        CreditCardEntity card = creditCardRepository.findByIdAndUserId(cardId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + cardId));

        BigDecimal availableCredit = card.getCreditLimit().subtract(card.getCurrentBalance());

        return paymentRepository.findByUserIdAndCardIdOrderByPaymentDateDesc(userId, cardId).stream()
                .map(p -> {
                    BigDecimal accBal = accountRepository.findById(p.getFromAccountId())
                            .map(AccountEntity::getCurrentBalance).orElse(BigDecimal.ZERO);
                    return PaymentResponse.from(p, accBal, card.getCurrentBalance(), availableCredit, 0);
                })
                .toList();
    }
}
