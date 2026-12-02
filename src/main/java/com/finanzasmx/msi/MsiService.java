package com.finanzasmx.msi;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.cards.PaymentEntity;
import com.finanzasmx.cards.PaymentRepository;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MsiService {

    private final MsiPurchaseRepository msiPurchaseRepository;
    private final MsiInstallmentRepository msiInstallmentRepository;
    private final CreditCardRepository creditCardRepository;
    private final AccountRepository accountRepository;
    private final PaymentRepository paymentRepository;
    private final TransactionRepository transactionRepository;

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MsiPurchaseResponse createMsiPurchase(String userId, CreateMsiPurchaseRequest request) {
        BigDecimal totalAmount = MoneyUtils.normalize(request.getTotalAmount());
        if (totalAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("El monto de la compra MSI debe ser estrictamente mayor a cero");
        }

        if (request.getTotalMonths() == null || request.getTotalMonths() < 2) {
            throw new BusinessException("El plazo en meses debe ser mayor o igual a 2");
        }

        CreditCardEntity card = creditCardRepository.findByIdAndUserIdForUpdate(request.getCardId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + request.getCardId()));

        boolean autoMarkPastPaid = request.getAutoMarkPastPaid() == null || request.getAutoMarkPastPaid();
        LocalDate today = LocalDate.now();
        int months = request.getTotalMonths();
        BigDecimal regularInstallment = totalAmount.divide(BigDecimal.valueOf(months), 2, RoundingMode.HALF_UP);
        BigDecimal accumulated = BigDecimal.ZERO;

        List<MsiInstallmentEntity> installments = new ArrayList<>();
        LocalDate currentEstimatedDate = request.getFirstInstallmentDate();
        String purchaseId = "msi_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24);
        BigDecimal remainingDebt = BigDecimal.ZERO.setScale(MoneyUtils.SCALE, RoundingMode.HALF_UP);

        for (int i = 1; i <= months; i++) {
            BigDecimal installmentAmount;
            if (i == months) {
                installmentAmount = MoneyUtils.normalize(totalAmount.subtract(accumulated));
            } else {
                installmentAmount = regularInstallment;
                accumulated = accumulated.add(installmentAmount);
            }

            boolean isPastDue = autoMarkPastPaid && currentEstimatedDate.isBefore(today);
            String instStatus = isPastDue ? "pagada" : "futura";
            String paymentOrigin = isPastDue ? "historical_default" : "unpaid";
            LocalDate paymentDate = isPastDue ? currentEstimatedDate : null;

            if (!isPastDue) {
                remainingDebt = remainingDebt.add(installmentAmount);
            }

            MsiInstallmentEntity inst = MsiInstallmentEntity.builder()
                    .id("msii_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24))
                    .userId(userId)
                    .msiPurchaseId(purchaseId)
                    .cardId(card.getId())
                    .installmentNumber(i)
                    .totalInstallments(months)
                    .amount(installmentAmount)
                    .estimatedDate(currentEstimatedDate)
                    .paymentDate(paymentDate)
                    .paymentOrigin(paymentOrigin)
                    .paymentId(null)
                    .status(instStatus)
                    .notes(isPastDue
                            ? "Cuota " + i + " de " + months + " marcada pagada retroactivamente"
                            : "Cuota " + i + " de " + months)
                    .createdAt(OffsetDateTime.now())
                    .build();

            installments.add(inst);
            currentEstimatedDate = currentEstimatedDate.plusMonths(1);
        }

        BigDecimal availableCredit = card.getAvailableCredit();
        if (remainingDebt.compareTo(availableCredit) > 0) {
            throw new BusinessException(
                    "Línea de crédito disponible insuficiente para financiar esta compra. Disponible: "
                            + MoneyUtils.format(availableCredit) + ", Deuda MSI pendiente: " + MoneyUtils.format(remainingDebt),
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "FIN_CRD_INSUFFICIENT_CREDIT"
            );
        }

        // Solo el saldo futuro vivo aumenta la deuda actual de la tarjeta (RN-MSI-03)
        card.setCurrentBalance(MoneyUtils.normalize(card.getCurrentBalance().add(remainingDebt)));
        creditCardRepository.save(card);

        String purchaseStatus = remainingDebt.compareTo(BigDecimal.ZERO) == 0 ? "completed" : "active";
        MsiPurchaseEntity purchase = MsiPurchaseEntity.builder()
                .id(purchaseId)
                .userId(userId)
                .cardId(card.getId())
                .categoryId(request.getCategoryId())
                .name(request.getName())
                .merchant(request.getMerchant() != null ? request.getMerchant() : "")
                .totalAmount(totalAmount)
                .purchaseDate(request.getPurchaseDate())
                .totalMonths(request.getTotalMonths())
                .firstInstallmentDate(request.getFirstInstallmentDate())
                .status(purchaseStatus)
                .createdAt(OffsetDateTime.now())
                .build();
        msiPurchaseRepository.save(purchase);

        // Registrar transacción económica maestra en la fecha de compra (RN-MSI-01)
        TransactionEntity tx = TransactionEntity.builder()
                .id("tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24))
                .userId(userId)
                .cardId(card.getId())
                .categoryId(request.getCategoryId())
                .type("msi_purchase")
                .amount(totalAmount)
                .description(request.getName() + " (" + request.getTotalMonths() + " MSI)")
                .merchant(purchase.getMerchant())
                .paymentMethod("msi")
                .date(request.getPurchaseDate())
                .status("completed")
                .createdAt(OffsetDateTime.now())
                .build();
        transactionRepository.save(tx);

        msiInstallmentRepository.saveAll(installments);

        List<MsiInstallmentResponse> installmentResponses = installments.stream()
                .map(MsiInstallmentResponse::from)
                .collect(Collectors.toList());

        return MsiPurchaseResponse.from(purchase, installmentResponses, remainingDebt);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MsiPurchaseResponse earlyPayoff(String userId, String purchaseId, EarlyPayoffMsiRequest request) {
        MsiPurchaseEntity purchase = msiPurchaseRepository.findByIdAndUserId(purchaseId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Compra MSI no encontrada: " + purchaseId));

        AccountEntity account = accountRepository.findByIdAndUserIdForUpdate(request.getFromAccountId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta bancaria no encontrada: " + request.getFromAccountId()));
        CreditCardEntity card = creditCardRepository.findByIdAndUserIdForUpdate(purchase.getCardId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + purchase.getCardId()));

        List<MsiInstallmentEntity> allInstallments = msiInstallmentRepository
                .findByMsiPurchaseIdOrderByInstallmentNumberAsc(purchaseId);

        List<MsiInstallmentEntity> pending = allInstallments.stream()
                .filter(i -> !"pagada".equalsIgnoreCase(i.getStatus()))
                .toList();

        if (pending.isEmpty()) {
            throw new BusinessException("La compra MSI no tiene cuotas pendientes por liquidar", HttpStatus.UNPROCESSABLE_ENTITY, "FIN_MSI_ALREADY_SETTLED");
        }

        BigDecimal payoffAmount = pending.stream()
                .map(MsiInstallmentEntity::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        payoffAmount = MoneyUtils.normalize(payoffAmount);

        account.setCurrentBalance(MoneyUtils.normalize(account.getCurrentBalance().subtract(payoffAmount)));
        accountRepository.save(account);

        BigDecimal newDebt = MoneyUtils.normalize(card.getCurrentBalance().subtract(payoffAmount));
        if (newDebt.compareTo(BigDecimal.ZERO) < 0) {
            newDebt = BigDecimal.ZERO.setScale(MoneyUtils.SCALE, RoundingMode.HALF_UP);
        }
        card.setCurrentBalance(newDebt);
        creditCardRepository.save(card);

        String paymentId = "pay_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24);
        PaymentEntity payment = PaymentEntity.builder()
                .id(paymentId)
                .userId(userId)
                .fromAccountId(account.getId())
                .cardId(card.getId())
                .amount(payoffAmount)
                .paymentDate(request.getPaymentDate())
                .allocationType("msi_liquidacion_anticipada")
                .status("completed")
                .createdAt(OffsetDateTime.now())
                .build();
        paymentRepository.save(payment);

        TransactionEntity tx = TransactionEntity.builder()
                .id("tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24))
                .userId(userId)
                .accountId(account.getId())
                .cardId(card.getId())
                .categoryId(null)
                .type("card_payment")
                .amount(payoffAmount)
                .description("Liquidación anticipada MSI: " + purchase.getName())
                .paymentMethod("debito")
                .date(request.getPaymentDate())
                .status("completed")
                .createdAt(OffsetDateTime.now())
                .build();
        transactionRepository.save(tx);

        for (MsiInstallmentEntity inst : pending) {
            inst.setStatus("pagada");
            inst.setPaymentDate(request.getPaymentDate());
            inst.setPaymentOrigin("early_settlement");
            inst.setPaymentId(paymentId);
            inst.setNotes("Liquidación anticipada en pago " + paymentId);
        }
        msiInstallmentRepository.saveAll(pending);

        purchase.setStatus("completed");
        msiPurchaseRepository.save(purchase);

        List<MsiInstallmentResponse> respList = allInstallments.stream()
                .map(MsiInstallmentResponse::from)
                .collect(Collectors.toList());

        return MsiPurchaseResponse.from(purchase, respList, BigDecimal.ZERO.setScale(MoneyUtils.SCALE, RoundingMode.HALF_UP));
    }

    @Transactional(readOnly = true)
    public List<MsiPurchaseResponse> listPurchases(String userId) {
        return msiPurchaseRepository.findByUserIdOrderByPurchaseDateDesc(userId).stream()
                .map(p -> {
                    List<MsiInstallmentEntity> insts = msiInstallmentRepository.findByMsiPurchaseIdOrderByInstallmentNumberAsc(p.getId());
                    BigDecimal remainingDebt = insts.stream()
                            .filter(i -> !"pagada".equalsIgnoreCase(i.getStatus()))
                            .map(MsiInstallmentEntity::getAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    List<MsiInstallmentResponse> respList = insts.stream().map(MsiInstallmentResponse::from).collect(Collectors.toList());
                    return MsiPurchaseResponse.from(p, respList, remainingDebt);
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<MsiInstallmentResponse> listPendingInstallments(String userId, String cardId) {
        if (cardId != null && !cardId.isBlank()) {
            return msiInstallmentRepository.findByUserIdAndCardIdAndStatusOrderByEstimatedDateAsc(userId, cardId, "futura")
                    .stream().map(MsiInstallmentResponse::from).collect(Collectors.toList());
        }
        return msiInstallmentRepository.findByUserIdAndStatusOrderByEstimatedDateAsc(userId, "futura")
                .stream().map(MsiInstallmentResponse::from).collect(Collectors.toList());
    }
}
