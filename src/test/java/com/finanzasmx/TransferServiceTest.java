package com.finanzasmx;

import com.finanzasmx.accounts.*;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.transactions.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TransferServiceTest {

    @Mock
    private TransferRepository transferRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @InjectMocks
    private TransferService transferService;

    private AccountEntity checkingAccount;
    private AccountEntity savingsAccount;
    private final String userId = "usr_100";

    @BeforeEach
    void setUp() {
        checkingAccount = new AccountEntity();
        checkingAccount.setId("acc_chk");
        checkingAccount.setUserId(userId);
        checkingAccount.setName("Nómina");
        checkingAccount.setAccountType("nomina");
        checkingAccount.setCurrentBalance(new BigDecimal("10000.00"));

        savingsAccount = new AccountEntity();
        savingsAccount.setId("acc_sav");
        savingsAccount.setUserId(userId);
        savingsAccount.setName("Ahorro");
        savingsAccount.setAccountType("ahorro");
        savingsAccount.setCurrentBalance(new BigDecimal("2000.00"));
    }

    @Test
    @DisplayName("REQ-02 / RN-04: Transferencia exitosa debita origen y abona destino con precisión exacta")
    void testSuccessfulTransfer() {
        when(accountRepository.findByIdAndUserIdForUpdate("acc_chk", userId)).thenReturn(Optional.of(checkingAccount));
        when(accountRepository.findByIdAndUserIdForUpdate("acc_sav", userId)).thenReturn(Optional.of(savingsAccount));
        when(transferRepository.save(any(TransferEntity.class))).thenAnswer(i -> i.getArgument(0));

        CreateTransferRequest req = new CreateTransferRequest();
        req.setFromAccountId("acc_chk");
        req.setToAccountId("acc_sav");
        req.setAmount(new BigDecimal("3500.50"));
        req.setDate(LocalDate.of(2026, 11, 19));
        req.setNotes("Ahorro quincenal");

        TransferResponse response = transferService.executeTransfer(userId, req);

        assertNotNull(response);
        assertEquals(new BigDecimal("3500.50"), response.getAmount());
        assertEquals(new BigDecimal("6499.50"), checkingAccount.getCurrentBalance()); // 10000.00 - 3500.50
        assertEquals(new BigDecimal("5500.50"), savingsAccount.getCurrentBalance());  // 2000.00 + 3500.50
        assertFalse(response.isLowBalanceAlert());

        verify(accountRepository, times(1)).save(checkingAccount);
        verify(accountRepository, times(1)).save(savingsAccount);
        verify(transactionRepository, times(2)).save(any());
    }

    @Test
    @DisplayName("REQ-02: Rechaza transferencia si la cuenta de origen y destino son la misma")
    void testTransferSameAccount() {
        CreateTransferRequest req = new CreateTransferRequest();
        req.setFromAccountId("acc_chk");
        req.setToAccountId("acc_chk");
        req.setAmount(new BigDecimal("500.00"));

        assertThrows(BusinessException.class, () -> transferService.executeTransfer(userId, req));
    }

    @Test
    @DisplayName("REQ-02 / REM-10: Permite sobregiro en transferencia emitiendo alerta de saldo bajo (< $500.00)")
    void testTransferOverdraftAllowedWithLowBalanceAlert() {
        when(accountRepository.findByIdAndUserIdForUpdate("acc_chk", userId)).thenReturn(Optional.of(checkingAccount));
        when(accountRepository.findByIdAndUserIdForUpdate("acc_sav", userId)).thenReturn(Optional.of(savingsAccount));
        when(transferRepository.save(any(TransferEntity.class))).thenAnswer(i -> i.getArgument(0));

        CreateTransferRequest req = new CreateTransferRequest();
        req.setFromAccountId("acc_chk");
        req.setToAccountId("acc_sav");
        req.setAmount(new BigDecimal("15000.00")); // Saldo era 10000.00 -> queda -5000.00
        req.setDate(LocalDate.now());

        TransferResponse response = transferService.executeTransfer(userId, req);

        assertEquals(new BigDecimal("-5000.00"), response.getFromAccountBalance());
        assertEquals(new BigDecimal("17000.00"), response.getToAccountBalance());
        assertTrue(response.isLowBalanceAlert());
    }
}
