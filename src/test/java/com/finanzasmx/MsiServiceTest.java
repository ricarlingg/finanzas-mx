package com.finanzasmx;

import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.msi.*;
import com.finanzasmx.transactions.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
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
        when(creditCardRepository.findByIdAndUserId("crd_plat", userId)).thenReturn(Optional.of(platinumCard));
        when(msiPurchaseRepository.save(any(MsiPurchaseEntity.class))).thenAnswer(i -> i.getArgument(0));

        CreateMsiPurchaseRequest req = new CreateMsiPurchaseRequest();
        req.setCardId("crd_plat");
        req.setName("Electrodoméstico");
        req.setTotalAmount(new BigDecimal("100.00"));
        req.setTotalMonths(3);
        req.setPurchaseDate(LocalDate.of(2026, 11, 19));
        req.setFirstInstallmentDate(LocalDate.of(2026, 12, 10));

        MsiPurchaseResponse response = msiService.createMsiPurchase(userId, req);

        assertNotNull(response);
        assertEquals(new BigDecimal("100.00"), response.getTotalAmount());
        assertEquals(3, response.getInstallments().size());

        // Cuota 1: 33.33, Cuota 2: 33.33, Cuota 3 (última): 33.34
        assertEquals(new BigDecimal("33.33"), response.getInstallments().get(0).getAmount());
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
        when(creditCardRepository.findByIdAndUserId("crd_plat", userId)).thenReturn(Optional.of(platinumCard));
        when(msiPurchaseRepository.save(any(MsiPurchaseEntity.class))).thenAnswer(i -> i.getArgument(0));

        CreateMsiPurchaseRequest req = new CreateMsiPurchaseRequest();
        req.setCardId("crd_plat");
        req.setName("Laptop");
        req.setTotalAmount(new BigDecimal("1000.00"));
        req.setTotalMonths(6);
        req.setPurchaseDate(LocalDate.of(2026, 11, 19));
        req.setFirstInstallmentDate(LocalDate.of(2026, 12, 10));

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
    @DisplayName("REQ-03: Rechaza compra MSI si el importe excede la línea de crédito disponible")
    void testMsiExceedsCreditLimit() {
        when(creditCardRepository.findByIdAndUserId("crd_plat", userId)).thenReturn(Optional.of(platinumCard));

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
