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
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final AccountRepository accountRepository;
    private final CreditCardRepository creditCardRepository;

    @Transactional(readOnly = true)
    public List<TransactionResponse> listTransactions(String userId, String type, String categoryId,
                                                      String accountId, String cardId, String status,
                                                      LocalDate startDate, LocalDate endDate) {
        return transactionRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream()
            .filter(t -> type == null || type.isBlank() || type.equalsIgnoreCase(t.getType()))
            .filter(t -> categoryId == null || categoryId.isBlank() || categoryId.equals(t.getCategoryId()))
            .filter(t -> accountId == null || accountId.isBlank() || accountId.equals(t.getAccountId()))
            .filter(t -> cardId == null || cardId.isBlank() || cardId.equals(t.getCardId()))
            .filter(t -> status == null || status.isBlank() || status.equalsIgnoreCase(t.getStatus()))
            .filter(t -> startDate == null || !t.getDate().isBefore(startDate))
            .filter(t -> endDate == null || !t.getDate().isAfter(endDate))
            .sorted(Comparator.comparing(TransactionEntity::getDate).reversed()
                .thenComparing(TransactionEntity::getCreatedAt, Comparator.reverseOrder()))
            .map(TransactionResponse::fromEntity)
            .toList();
    }

    @Transactional(readOnly = true)
    public TransactionResponse getTransaction(String userId, String id) {
        TransactionEntity tx = transactionRepository.findByIdAndUserId(id, userId)
            .filter(t -> t.getDeletedAt() == null)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada: " + id));
        return TransactionResponse.fromEntity(tx);
    }

    @Transactional
    public TransactionResponse cancelTransaction(String userId, String id) {
        TransactionEntity tx = transactionRepository.findByIdAndUserId(id, userId)
            .filter(t -> t.getDeletedAt() == null)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada: " + id));

        if ("cancelled".equalsIgnoreCase(tx.getStatus())) {
            throw new BusinessException("La transacción ya se encuentra cancelada", HttpStatus.UNPROCESSABLE_ENTITY, "FIN_TX_ALREADY_CANCELLED");
        }

        if ("completed".equalsIgnoreCase(tx.getStatus())) {
            reverseFinancialEffect(userId, tx);
        }

        tx.setStatus("cancelled");
        transactionRepository.save(tx);
        return TransactionResponse.fromEntity(tx);
    }

    @Transactional
    public TransactionResponse executeScheduledTransaction(String userId, String id) {
        TransactionEntity tx = transactionRepository.findByIdAndUserId(id, userId)
            .filter(t -> t.getDeletedAt() == null)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada: " + id));

        if ("completed".equalsIgnoreCase(tx.getStatus())) {
            throw new BusinessException("La transacción ya fue ejecutada", HttpStatus.UNPROCESSABLE_ENTITY, "FIN_TX_ALREADY_COMPLETED");
        }
        if ("cancelled".equalsIgnoreCase(tx.getStatus())) {
            throw new BusinessException("No se puede ejecutar una transacción cancelada", HttpStatus.UNPROCESSABLE_ENTITY, "FIN_TX_CANCELLED");
        }

        applyFinancialEffect(userId, tx);
        tx.setStatus("completed");
        transactionRepository.save(tx);
        return TransactionResponse.fromEntity(tx);
    }

    private void applyFinancialEffect(String userId, TransactionEntity tx) {
        BigDecimal amount = MoneyUtils.normalize(tx.getAmount());
        if ("income".equalsIgnoreCase(tx.getType()) && tx.getAccountId() != null) {
            AccountEntity acc = accountRepository.findByIdAndUserIdForUpdate(tx.getAccountId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + tx.getAccountId()));
            acc.setCurrentBalance(MoneyUtils.normalize(acc.getCurrentBalance().add(amount)));
            accountRepository.save(acc);
        } else if ("expense".equalsIgnoreCase(tx.getType())) {
            if ("tarjeta_credito".equalsIgnoreCase(tx.getPaymentMethod()) && tx.getCardId() != null) {
                CreditCardEntity card = creditCardRepository.findByIdAndUserIdForUpdate(tx.getCardId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Tarjeta no encontrada: " + tx.getCardId()));
                if (amount.compareTo(card.getAvailableCredit()) > 0) {
                    throw new BusinessException("Crédito insuficiente en tarjeta", HttpStatus.UNPROCESSABLE_ENTITY, "FIN_CRD_INSUFFICIENT_CREDIT");
                }
                card.setCurrentBalance(MoneyUtils.normalize(card.getCurrentBalance().add(amount)));
                creditCardRepository.save(card);
            } else if (tx.getAccountId() != null) {
                AccountEntity acc = accountRepository.findByIdAndUserIdForUpdate(tx.getAccountId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + tx.getAccountId()));
                acc.setCurrentBalance(MoneyUtils.normalize(acc.getCurrentBalance().subtract(amount)));
                accountRepository.save(acc);
            }
        }
    }

    private void reverseFinancialEffect(String userId, TransactionEntity tx) {
        BigDecimal amount = MoneyUtils.normalize(tx.getAmount());
        String type = tx.getType().toLowerCase();
        if ("expense".equals(type) || "msi_purchase".equals(type)) {
            if ("tarjeta_credito".equalsIgnoreCase(tx.getPaymentMethod()) || "msi".equalsIgnoreCase(tx.getPaymentMethod())) {
                if (tx.getCardId() != null) {
                    CreditCardEntity card = creditCardRepository.findByIdAndUserIdForUpdate(tx.getCardId(), userId)
                        .orElseThrow(() -> new ResourceNotFoundException("Tarjeta no encontrada: " + tx.getCardId()));
                    BigDecimal newDebt = MoneyUtils.normalize(card.getCurrentBalance().subtract(amount));
                    if (newDebt.compareTo(BigDecimal.ZERO) < 0) newDebt = MoneyUtils.normalize(BigDecimal.ZERO);
                    card.setCurrentBalance(newDebt);
                    creditCardRepository.save(card);
                }
            } else if (tx.getAccountId() != null) {
                AccountEntity acc = accountRepository.findByIdAndUserIdForUpdate(tx.getAccountId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + tx.getAccountId()));
                acc.setCurrentBalance(MoneyUtils.normalize(acc.getCurrentBalance().add(amount)));
                accountRepository.save(acc);
            }
        } else if ("income".equals(type) && tx.getAccountId() != null) {
            AccountEntity acc = accountRepository.findByIdAndUserIdForUpdate(tx.getAccountId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + tx.getAccountId()));
            acc.setCurrentBalance(MoneyUtils.normalize(acc.getCurrentBalance().subtract(amount)));
            accountRepository.save(acc);
        }
    }
}
