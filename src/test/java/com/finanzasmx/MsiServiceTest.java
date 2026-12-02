package com.finanzasmx;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.cards.PaymentEntity;
import com.finanzasmx.cards.PaymentRepository;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.msi.*;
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
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MsiServiceTest {

    @Mock
    private MsiPurchaseRepository msiPurchaseRepository;

    @Mock
    private MsiInstallmentRepository msiInstallmentRepository;

    @Mock
    private CreditCardRepository creditCardRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @InjectMocks
    private MsiService msiService;

    private CreditCardEntity platinumCard;
    private final String userId = "usr_msi_1";

    @BeforeEach
    void setUp() {
        platinumCard = new CreditCardEntity();
        platinumCard.setId("crd_plat");
        platinumCard.setUserId(userId);
        platinumCard.setName("BBVA Platinum");
        platinumCard.setBank("BBVA");
        platinumCard.setCreditLimit(new BigDecimal("50000.00"));
        platinumCard.setCurrentBalance(new BigDecimal("10000.00")); // Disponible = 40,000.00
    }

    @Test
    @DisplayName("REQ-03 / RN-02: Absorción de residuo en la N-ésima cuota para compra de $100.00 a 3 meses")
    void testMsiInstallmentsExactCentAbsorption3Months() {
        when(creditCardRepository.findByIdAndUserIdForUpdate("crd_plat", userId)).thenReturn(Optional.of(platinumCard));
        when(msiPurchaseRepository.save(any(MsiPurchaseEntity.class))).thenAnswer(i -> i.getArgument(0));

        LocalDate futureStart = LocalDate.now().plusMonths(1);
        CreateMsiPurchaseRequest req = new CreateMsiPurchaseRequest();
        req.setCardId("crd_plat");
        req.setName("Electrodoméstico");
        req.setTotalAmount(new BigDecimal("100.00"));
        req.setTotalMonths(3);
        req.setPurchaseDate(LocalDate.now());
        req.setFirstInstallmentDate(futureStart);

        MsiPurchaseResponse response = msiService.createMsiPurchase(userId, req);

        assertNotNull(response);
        assertEquals(new BigDecimal("100.00"), response.getTotalAmount());
        assertEquals(3, response.getInstallments().size());

        // Cuota 1: 33.33, Cuota 2: 33.33, Cuota 3 (última): 33.34, todas 'unpaid'
        assertEquals(new BigDecimal("33.33"), response.getInstallments().get(0).getAmount());
        assertEquals("unpaid", response.getInstallments().get(0).getPaymentOrigin());
        assertEquals(new BigDecimal("33.33"), response.getInstallments().get(1).getAmount());
        assertEquals(new BigDecimal("33.34"), response.getInstallments().get(2).getAmount());

        BigDecimal totalSum = response.getInstallments().stream()
                .map(MsiInstallmentResponse::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(new BigDecimal("100.00"), totalSum, "La suma exacta de todas las cuotas debe ser igual al monto total financiado");

        // Deuda de la tarjeta debe haber aumentado de 10000.00 a 10100.00
        assertEquals(new BigDecimal("10100.00"), platinumCard.getCurrentBalance());
        verify(creditCardRepository, times(1)).save(platinumCard);
        verify(msiInstallmentRepository, times(1)).saveAll(any());
    }

    @Test
    @DisplayName("REQ-03 / RN-02: Absorción de residuo para compra de $1,000.00 a 6 meses")
    void testMsiInstallmentsExactCentAbsorption6Months() {
        when(creditCardRepository.findByIdAndUserIdForUpdate("crd_plat", userId)).thenReturn(Optional.of(platinumCard));
        when(msiPurchaseRepository.save(any(MsiPurchaseEntity.class))).thenAnswer(i -> i.getArgument(0));

        LocalDate futureStart = LocalDate.now().plusMonths(1);
        CreateMsiPurchaseRequest req = new CreateMsiPurchaseRequest();
        req.setCardId("crd_plat");
        req.setName("Laptop");
        req.setTotalAmount(new BigDecimal("1000.00"));
        req.setTotalMonths(6);
        req.setPurchaseDate(LocalDate.now());
        req.setFirstInstallmentDate(futureStart);

        MsiPurchaseResponse response = msiService.createMsiPurchase(userId, req);

        assertNotNull(response);
        assertEquals(6, response.getInstallments().size());

        // 1000.00 / 6 = 166.67. 166.67 * 5 = 833.35. Cuota 6 = 1000.00 - 833.35 = 166.65.
        for (int i = 0; i < 5; i++) {
            assertEquals(new BigDecimal("166.67"), response.getInstallments().get(i).getAmount());
        }
        assertEquals(new BigDecimal("166.65"), response.getInstallments().get(5).getAmount());

        BigDecimal totalSum = response.getInstallments().stream()
                .map(MsiInstallmentResponse::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(new BigDecimal("1000.00"), totalSum);
    }

    @Test
    @DisplayName("REQ-03 / RN-MSI-03 / P-01: Cuotas pasadas en compra retroactiva se marcan 'pagada' con payment_origin='historical_default'")
    void testRetroactiveMsiAutoMarksPastInstallmentsPaid() {
        when(creditCardRepository.findByIdAndUserIdForUpdate("crd_plat", userId)).thenReturn(Optional.of(platinumCard));
        when(msiPurchaseRepository.save(any(MsiPurchaseEntity.class))).thenAnswer(i -> i.getArgument(0));

        LocalDate twoMonthsAgo = LocalDate.now().minusMonths(2);
        CreateMsiPurchaseRequest req = new CreateMsiPurchaseRequest();
        req.setCardId("crd_plat");
        req.setName("Refrigerador retroactivo");
        req.setTotalAmount(new BigDecimal("3000.00"));
        req.setTotalMonths(3);
        req.setPurchaseDate(twoMonthsAgo.minusDays(5));
        req.setFirstInstallmentDate(twoMonthsAgo);
        req.setAutoMarkPastPaid(true);

        MsiPurchaseResponse response = msiService.createMsiPurchase(userId, req);

        assertEquals("pagada", response.getInstallments().get(0).getStatus());
        assertEquals("historical_default", response.getInstallments().get(0).getPaymentOrigin());
        assertEquals("pagada", response.getInstallments().get(1).getStatus());
        assertEquals("historical_default", response.getInstallments().get(1).getPaymentOrigin());
        assertEquals("futura", response.getInstallments().get(2).getStatus());
        assertEquals("unpaid", response.getInstallments().get(2).getPaymentOrigin());
        // Solo la 3ra cuota ($1000.00) queda viva en deuda de tarjeta
        assertEquals(new BigDecimal("1000.00"), response.getRemainingDebt());
        assertEquals(new BigDecimal("11000.00"), platinumCard.getCurrentBalance());
    }

    @Test
    @DisplayName("REQ-03 / P-04 Opción A: Liquidación anticipada debita cuenta real, marca 'early_settlement' y liga payment_id")
    void testEarlyPayoffDebitsAccountAndSettlesInstallments() {
        MsiPurchaseEntity purchase = MsiPurchaseEntity.builder()
                .id("msi_early_1")
                .userId(userId)
                .cardId("crd_plat")
                .name("Celular")
                .totalAmount(new BigDecimal("3000.00"))
                .status("active")
                .build();

        MsiInstallmentEntity i1 = MsiInstallmentEntity.builder()
                .id("msii_1").userId(userId).msiPurchaseId("msi_early_1").cardId("crd_plat")
                .installmentNumber(1).totalInstallments(3).amount(new BigDecimal("1000.00"))
                .status("pagada").paymentOrigin("historical_default").build();
        MsiInstallmentEntity i2 = MsiInstallmentEntity.builder()
                .id("msii_2").userId(userId).msiPurchaseId("msi_early_1").cardId("crd_plat")
                .installmentNumber(2).totalInstallments(3).amount(new BigDecimal("1000.00"))
                .status("futura").paymentOrigin("unpaid").build();
        MsiInstallmentEntity i3 = MsiInstallmentEntity.builder()
                .id("msii_3").userId(userId).msiPurchaseId("msi_early_1").cardId("crd_plat")
                .installmentNumber(3).totalInstallments(3).amount(new BigDecimal("1000.00"))
                .status("futura").paymentOrigin("unpaid").build();

        AccountEntity account = AccountEntity.builder()
                .id("acc_nom").userId(userId).name("Nómina").accountType("nomina")
                .currentBalance(new BigDecimal("5000.00")).status("active").build();

        platinumCard.setCurrentBalance(new BigDecimal("2000.00"));

        when(msiPurchaseRepository.findByIdAndUserId("msi_early_1", userId)).thenReturn(Optional.of(purchase));
        when(msiInstallmentRepository.findByMsiPurchaseIdOrderByInstallmentNumberAsc("msi_early_1"))
                .thenReturn(List.of(i1, i2, i3));
        when(accountRepository.findByIdAndUserIdForUpdate("acc_nom", userId)).thenReturn(Optional.of(account));
        when(creditCardRepository.findByIdAndUserIdForUpdate("crd_plat", userId)).thenReturn(Optional.of(platinumCard));
        when(paymentRepository.save(any(PaymentEntity.class))).thenAnswer(i -> i.getArgument(0));

        EarlyPayoffMsiRequest req = new EarlyPayoffMsiRequest();
        req.setFromAccountId("acc_nom");
        req.setPaymentDate(LocalDate.now());

        MsiPurchaseResponse resp = msiService.earlyPayoff(userId, "msi_early_1", req);

        assertEquals("completed", resp.getStatus());
        assertEquals(new BigDecimal("0.00"), resp.getRemainingDebt());
        assertEquals(new BigDecimal("3000.00"), account.getCurrentBalance());
        assertEquals(new BigDecimal("0.00"), platinumCard.getCurrentBalance());
        assertEquals("early_settlement", i2.getPaymentOrigin());
        assertNotNull(i2.getPaymentId());
        assertEquals("early_settlement", i3.getPaymentOrigin());
        assertEquals(i2.getPaymentId(), i3.getPaymentId());
    }

    @Test
    @DisplayName("REQ-03: Rechaza compra MSI si el importe excede la línea de crédito disponible")
    void testMsiExceedsCreditLimit() {
        when(creditCardRepository.findByIdAndUserIdForUpdate("crd_plat", userId)).thenReturn(Optional.of(platinumCard));

        CreateMsiPurchaseRequest req = new CreateMsiPurchaseRequest();
        req.setCardId("crd_plat");
        req.setName("Viaje Internacional");
        req.setTotalAmount(new BigDecimal("45000.00")); // Disponible es 40,000.00
        req.setTotalMonths(12);
        req.setPurchaseDate(LocalDate.now());
        req.setFirstInstallmentDate(LocalDate.now().plusMonths(1));

        assertThrows(BusinessException.class, () -> msiService.createMsiPurchase(userId, req));
    }
}
