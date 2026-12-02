package com.finanzasmx.accounts;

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
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TransferService {

    private final TransferRepository transferRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TransferResponse executeTransfer(String userId, CreateTransferRequest request) {
        if (request.getFromAccountId().equals(request.getToAccountId())) {
            throw new BusinessException("La cuenta de origen y destino no pueden ser iguales");
        }

        BigDecimal normalizedAmount = MoneyUtils.normalize(request.getAmount());
        if (normalizedAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("El importe a transferir debe ser estrictamente mayor a cero");
        }

        String fromId = request.getFromAccountId();
        String toId = request.getToAccountId();
        String firstLockId = fromId.compareTo(toId) < 0 ? fromId : toId;
        String secondLockId = fromId.compareTo(toId) < 0 ? toId : fromId;

        AccountEntity firstLocked = accountRepository.findByIdAndUserIdForUpdate(firstLockId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + firstLockId));
        AccountEntity secondLocked = accountRepository.findByIdAndUserIdForUpdate(secondLockId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada: " + secondLockId));

        AccountEntity fromAccount = fromId.equals(firstLockId) ? firstLocked : secondLocked;
        AccountEntity toAccount = toId.equals(firstLockId) ? firstLocked : secondLocked;

        // Ejecutar débitos y créditos con precisión exacta (RN-ACC-03: saldo negativo permitido con alerta)
        BigDecimal newFromBalance = MoneyUtils.normalize(fromAccount.getCurrentBalance().subtract(normalizedAmount));
        BigDecimal newToBalance = MoneyUtils.normalize(toAccount.getCurrentBalance().add(normalizedAmount));
        fromAccount.setCurrentBalance(newFromBalance);
        toAccount.setCurrentBalance(newToBalance);

        accountRepository.save(fromAccount);
        accountRepository.save(toAccount);

        boolean lowBalanceAlert = newFromBalance.compareTo(new BigDecimal("500.00")) < 0;

        String transferId = "trf_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24);
        TransferEntity transfer = new TransferEntity(
                transferId,
                userId,
                fromAccount.getId(),
                toAccount.getId(),
                normalizedAmount,
                request.getDate(),
                request.getNotes()
        );
        transferRepository.save(transfer);

        // Registrar en el libro mayor como operaciones neutras (sin categoría de gasto)
        TransactionEntity txOut = TransactionEntity.builder()
                .id("tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24))
                .userId(userId)
                .accountId(fromAccount.getId())
                .categoryId(null)
                .type("transfer_out")
                .amount(normalizedAmount)
                .description("Traspaso a " + toAccount.getName() + (request.getNotes() != null ? " - " + request.getNotes() : ""))
                .paymentMethod(fromAccount.getAccountType().toLowerCase())
                .date(request.getDate())
                .status("completed")
                .createdAt(OffsetDateTime.now())
                .build();

        TransactionEntity txIn = TransactionEntity.builder()
                .id("tx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24))
                .userId(userId)
                .accountId(toAccount.getId())
                .categoryId(null)
                .type("transfer_in")
                .amount(normalizedAmount)
                .description("Traspaso desde " + fromAccount.getName() + (request.getNotes() != null ? " - " + request.getNotes() : ""))
                .paymentMethod(toAccount.getAccountType().toLowerCase())
                .date(request.getDate())
                .status("completed")
                .createdAt(OffsetDateTime.now())
                .build();

        transactionRepository.save(txOut);
        transactionRepository.save(txIn);

        return TransferResponse.from(transfer, fromAccount.getCurrentBalance(), toAccount.getCurrentBalance(), lowBalanceAlert);
    }

    @Transactional(readOnly = true)
    public List<TransferResponse> listTransfers(String userId) {
        return transferRepository.findByUserIdOrderByTransferDateDesc(userId).stream()
                .map(t -> {
                    BigDecimal fromBal = accountRepository.findById(t.getFromAccountId())
                            .map(AccountEntity::getCurrentBalance).orElse(BigDecimal.ZERO);
                    BigDecimal toBal = accountRepository.findById(t.getToAccountId())
                            .map(AccountEntity::getCurrentBalance).orElse(BigDecimal.ZERO);
                    return TransferResponse.from(t, fromBal, toBal);
                })
                .collect(Collectors.toList());
    }
}
