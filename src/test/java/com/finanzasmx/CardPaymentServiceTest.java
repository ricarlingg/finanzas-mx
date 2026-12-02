package com.finanzasmx;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.cards.*;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.msi.MsiInstallmentEntity;
import com.finanzasmx.msi.MsiInstallmentRepository;
import com.finanzasmx.msi.MsiPurchaseEntity;
import com.finanzasmx.msi.MsiPurchaseRepository;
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
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CardPaymentServiceTest {

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private CreditCardRepository creditCardRepository;

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private MsiInstallmentRepository msiInstallmentRepository;

    @Mock
    private MsiPurchaseRepository msiPurchaseRepository;

    @InjectMocks
    private CardPaymentService cardPaymentService;

    private AccountEntity bankAccount;
    private CreditCardEntity goldCard;
    private final String userId = "usr_pay_1";
    private final String cardId = "crd_gold_1";

    @BeforeEach
    void setUp() {
        bankAccount = new AccountEntity();
        bankAccount.setId("acc_bbva");
        bankAccount.setUserId(userId);
        bankAccount.setName("Nómina");
        bankAccount.setAccountType("nomina");
        bankAccount.setCurrentBalance(new BigDecimal("15000.00"));

        goldCard = new CreditCardEntity();
        goldCard.setId(cardId);
        goldCard.setUserId(userId);
        goldCard.setName("Oro BBVA");
        goldCard.setBank("BBVA");
        goldCard.setCreditLimit(new BigDecimal("30000.00"));
        goldCard.setCurrentBalance(new BigDecimal("8000.00"));
    }

    @Test
    @DisplayName("REQ-04 / RN-03 / P-03 / P-01: Pago de tarjeta debita cuenta, amortiza pasivo y concilia cuotas MSI con payment_origin='app_payment'")
    void testExecutePaymentWithFifoMsiReconciliation() {
        when(accountRepository.findByIdAndUserIdForUpdate("acc_bbva", userId)).thenReturn(Optional.of(bankAccount));
        when(creditCardRepository.findByIdAndUserIdForUpdate(cardId, userId)).thenReturn(Optional.of(goldCard));
        when(paymentRepository.save(any(PaymentEntity.class))).thenAnswer(i -> i.getArgument(0));

        // Cuotas MSI pendientes ordenadas por fecha
        MsiInstallmentEntity inst1 = MsiInstallmentEntity.builder()
                .id("inst_1").userId(userId).msiPurchaseId("msi_p1").cardId(cardId)
                .amount(new BigDecimal("1500.00")).status("futura").installmentNumber(1).build();

        MsiInstallmentEntity inst2 = MsiInstallmentEntity.builder()
                .id("inst_2").userId(userId).msiPurchaseId("msi_p1").cardId(cardId)
                .amount(new BigDecimal("1500.00")).status("futura").installmentNumber(2).build();

        when(msiInstallmentRepository.findByUserIdAndCardIdAndStatusOrderByEstimatedDateAsc(userId, cardId, "futura"))
                .thenReturn(Arrays.asList(inst1, inst2));
        when(msiInstallmentRepository.findByMsiPurchaseIdOrderByInstallmentNumberAsc("msi_p1"))
                .thenReturn(Arrays.asList(inst1, inst2));

        CreatePaymentRequest req = new CreatePaymentRequest();
        req.setFromAccountId("acc_bbva");
        req.setAmount(new BigDecimal("3000.00"));
        req.setPaymentDate(LocalDate.of(2026, 11, 19));

        PaymentResponse response = cardPaymentService.executePayment(userId, cardId, req);

        assertNotNull(response);
        assertEquals(new BigDecimal("3000.00"), response.getAmount());
        assertEquals(new BigDecimal("12000.00"), bankAccount.getCurrentBalance()); // 15000 - 3000
        assertEquals(new BigDecimal("5000.00"), goldCard.getCurrentBalance());     // 8000 - 3000
        assertEquals(2, response.getReconciledMsiInstallmentsCount(), "Debe conciliar las 2 cuotas de $1,500");
        assertFalse(response.isLowBalanceAlert());

        assertEquals("pagada", inst1.getStatus());
        assertEquals("app_payment", inst1.getPaymentOrigin());
        assertEquals(response.getId(), inst1.getPaymentId());
        assertEquals("pagada", inst2.getStatus());
        assertEquals("app_payment", inst2.getPaymentOrigin());
        assertEquals(response.getId(), inst2.getPaymentId());

        verify(accountRepository, times(1)).save(bankAccount);
        verify(creditCardRepository, times(1)).save(goldCard);
        verify(transactionRepository, times(1)).save(any());
    }

    @Test
    @DisplayName("REQ-04 / REM-10: Permite pago a tarjeta con sobregiro en cuenta y emite alerta de saldo bajo (< $500.00)")
    void testOverdraftAllowedWithLowBalanceAlertForCardPayment() {
        when(accountRepository.findByIdAndUserIdForUpdate("acc_bbva", userId)).thenReturn(Optional.of(bankAccount));
        when(creditCardRepository.findByIdAndUserIdForUpdate(cardId, userId)).thenReturn(Optional.of(goldCard));
        when(paymentRepository.save(any(PaymentEntity.class))).thenAnswer(i -> i.getArgument(0));
        when(msiInstallmentRepository.findByUserIdAndCardIdAndStatusOrderByEstimatedDateAsc(userId, cardId, "futura"))
                .thenReturn(Collections.emptyList());

        CreatePaymentRequest req = new CreatePaymentRequest();
        req.setFromAccountId("acc_bbva");
        req.setAmount(new BigDecimal("20000.00")); // Saldo era 15000.00 -> queda -5000.00
        req.setPaymentDate(LocalDate.now());

        PaymentResponse response = cardPaymentService.executePayment(userId, cardId, req);

        assertEquals(new BigDecimal("-5000.00"), response.getUpdatedAccountBalance());
        assertEquals(new BigDecimal("0.00"), response.getUpdatedCardDebt());
        assertTrue(response.isLowBalanceAlert());
    }
}
