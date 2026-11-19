package com.finanzasmx.msi;

import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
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

        CreditCardEntity card = creditCardRepository.findByIdAndUserId(request.getCardId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + request.getCardId()));

        BigDecimal availableCredit = card.getCreditLimit().subtract(card.getCurrentBalance());
        if (totalAmount.compareTo(availableCredit) > 0) {
            throw new BusinessException("Línea de crédito disponible insuficiente para financiar esta compra. Disponible: "
                    + MoneyUtils.format(availableCredit) + ", Solicitado: " + MoneyUtils.format(totalAmount));
        }

        // Aumentar la deuda de la tarjeta por el monto total de la compra (impacto contable inmediato en pasivos)
        card.setCurrentBalance(card.getCurrentBalance().add(totalAmount));
        creditCardRepository.save(card);

        String purchaseId = "msi_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24);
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
                .status("active")
                .createdAt(OffsetDateTime.now())
                .build();
        msiPurchaseRepository.save(purchase);

        // Registrar transacción de gasto económico para el tablero general de consumos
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

        // Desglose de cuotas con absorción de redondeo en la última cuota (RN-02)
        int months = request.getTotalMonths();
        BigDecimal regularInstallment = totalAmount.divide(BigDecimal.valueOf(months), 2, RoundingMode.HALF_UP);
        BigDecimal accumulated = BigDecimal.ZERO;

        List<MsiInstallmentEntity> installments = new ArrayList<>();
        LocalDate currentEstimatedDate = request.getFirstInstallmentDate();

        for (int i = 1; i <= months; i++) {
            BigDecimal installmentAmount;
            if (i == months) {
                // La última cuota absorbe el centavo residual exacto
                installmentAmount = totalAmount.subtract(accumulated);
            } else {
                installmentAmount = regularInstallment;
                accumulated = accumulated.add(installmentAmount);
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
                    .paymentOrigin("historical_default")
                    .status("futura")
                    .notes("Cuota " + i + " de " + months)
                    .createdAt(OffsetDateTime.now())
                    .build();

            installments.add(inst);
            currentEstimatedDate = currentEstimatedDate.plusMonths(1);
        }

        msiInstallmentRepository.saveAll(installments);

        List<MsiInstallmentResponse> installmentResponses = installments.stream()
                .map(MsiInstallmentResponse::from)
                .collect(Collectors.toList());

        return MsiPurchaseResponse.from(purchase, installmentResponses, totalAmount);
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
