package com.finanzasmx.transactions;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.common.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ExpenseService {

    private final AccountRepository accountRepository;
    private final CreditCardRepository creditCardRepository;
    private final TransactionRepository transactionRepository;

    @Transactional
    public ExpenseResponse createExpense(String userId, CreateExpenseRequest request) {
        BigDecimal amount = MoneyUtils.parse(request.amount());
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("El importe del gasto debe ser estrictamente mayor a cero", HttpStatus.BAD_REQUEST);
        }

        String updatedAccountBalance = null;
        String updatedCardDebt = null;
        String updatedAvailableCredit = null;
        boolean lowBalanceAlert = false;
        BigDecimal lowBalanceThreshold = new BigDecimal("500.00");

        String method = request.paymentMethod().toLowerCase().trim();

        if ("debito".equals(method) || "efectivo".equals(method)) {
            if (request.accountId() == null || request.accountId().isBlank()) {
                throw new BusinessException("El account_id es obligatorio para gastos con débito o efectivo");
            }

            AccountEntity account = accountRepository.findByIdAndUserIdForUpdate(request.accountId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta bancaria no encontrada: " + request.accountId()));

            BigDecimal newBalance = account.getCurrentBalance().subtract(amount).setScale(MoneyUtils.SCALE, RoundingMode.HALF_UP);
            account.setCurrentBalance(newBalance);
            accountRepository.save(account);

            updatedAccountBalance = MoneyUtils.format(newBalance);
            lowBalanceAlert = newBalance.compareTo(lowBalanceThreshold) < 0;

        } else if ("tarjeta_credito".equals(method)) {
            if (request.cardId() == null || request.cardId().isBlank()) {
                throw new BusinessException("El card_id es obligatorio para gastos con tarjeta de crédito");
            }

            CreditCardEntity card = creditCardRepository.findByIdAndUserIdForUpdate(request.cardId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tarjeta de crédito no encontrada: " + request.cardId()));

            BigDecimal availableCredit = card.getAvailableCredit();
            if (amount.compareTo(availableCredit) > 0) {
                throw new BusinessException(
                    "Crédito insuficiente en la tarjeta de crédito. Disponible: " + MoneyUtils.format(availableCredit) +
                    ", Solicitado: " + MoneyUtils.format(amount),
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "FIN_CRD_INSUFFICIENT_CREDIT"
                );
            }

            BigDecimal newDebt = card.getCurrentBalance().add(amount).setScale(MoneyUtils.SCALE, RoundingMode.HALF_UP);
            card.setCurrentBalance(newDebt);
            creditCardRepository.save(card);

            updatedCardDebt = MoneyUtils.format(newDebt);
            updatedAvailableCredit = MoneyUtils.format(card.getAvailableCredit());

        } else {
            throw new BusinessException("Método de pago no reconocido: " + request.paymentMethod());
        }

        // RN-EXP-02: Detección pasiva de duplicados en ventana de +- 2 días
        String merchant = request.merchant() != null ? request.merchant().trim() : "";
        List<String> potentialDuplicates = transactionRepository.findPotentialDuplicates(
            userId,
            amount,
            request.date().minusDays(2),
            request.date().plusDays(2)
        ).stream()
            .filter(tx -> merchant.isEmpty() || tx.getMerchant().equalsIgnoreCase(merchant))
            .map(TransactionEntity::getId)
            .toList();

        // Registrar transacción canónica
        String txId = "tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        TransactionEntity transaction = TransactionEntity.builder()
            .id(txId)
            .userId(userId)
            .accountId(request.accountId())
            .cardId(request.cardId())
            .categoryId(request.categoryId())
            .type("expense")
            .amount(amount)
            .description(request.description())
            .merchant(merchant)
            .paymentMethod(method)
            .date(request.date())
            .status("completed")
            .createdAt(OffsetDateTime.now())
            .build();

        transactionRepository.save(transaction);

        return new ExpenseResponse(
            txId,
            request.clientTxId(),
            "completed",
            updatedAccountBalance,
            updatedCardDebt,
            updatedAvailableCredit,
            potentialDuplicates,
            lowBalanceAlert
        );
    }
}
