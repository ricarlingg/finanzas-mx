package com.finanzasmx;

import com.finanzasmx.accounts.AccountEntity;
import com.finanzasmx.accounts.AccountRepository;
import com.finanzasmx.cards.CreditCardEntity;
import com.finanzasmx.cards.CreditCardRepository;
import com.finanzasmx.common.BusinessException;
import com.finanzasmx.transactions.CreateExpenseRequest;
import com.finanzasmx.transactions.ExpenseResponse;
import com.finanzasmx.transactions.ExpenseService;
import com.finanzasmx.transactions.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExpenseServiceTest {

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private CreditCardRepository creditCardRepository;

    @Mock
    private TransactionRepository transactionRepository;

    private ExpenseService expenseService;

    private final String userId = "usr_test_001";

    @BeforeEach
    void setUp() {
        expenseService = new ExpenseService(accountRepository, creditCardRepository, transactionRepository);
    }

    @Test
    @DisplayName("Gasto con débito reduce el saldo disponible de la cuenta bancaria de forma determinista (RN-ACC-01)")
    void testDebitExpenseReducesAccountBalance() {
        AccountEntity account = AccountEntity.builder()
            .id("acc_bbva_01")
            .userId(userId)
            .name("BBVA Nómina")
            .accountType("nomina")
            .currentBalance(new BigDecimal("10000.00"))
            .status("active")
            .build();

        when(accountRepository.findByIdAndUserIdForUpdate("acc_bbva_01", userId))
            .thenReturn(Optional.of(account));
        when(transactionRepository.findPotentialDuplicates(eq(userId), any(), any(), any()))
            .thenReturn(Collections.emptyList());

        CreateExpenseRequest request = new CreateExpenseRequest(
            "tx_loc_client_001",
            "acc_bbva_01",
            null,
            "cat_supermercado",
            "1250.50",
            "Despensa quincenal",
            "Costco",
            "debito",
            LocalDate.of(2026, 10, 30)
        );

        ExpenseResponse response = expenseService.createExpense(userId, request);

        assertThat(response.status()).isEqualTo("completed");
        assertThat(response.clientTxId()).isEqualTo("tx_loc_client_001");
        assertThat(response.updatedAccountBalance()).isEqualTo("8749.50");
        assertThat(account.getCurrentBalance()).isEqualByComparingTo("8749.50");
        verify(accountRepository).save(account);
        verify(transactionRepository).save(any());
    }

    @Test
    @DisplayName("Gasto con tarjeta incrementa la deuda y reduce crédito sin alterar cuentas bancarias (RN-EXP-01)")
    void testCreditCardExpenseIncreasesDebtAndPreservesCash() {
        CreditCardEntity card = CreditCardEntity.builder()
            .id("crd_oro_01")
            .userId(userId)
            .bank("BBVA")
            .name("BBVA Oro")
            .lastFour("1234")
            .creditLimit(new BigDecimal("50000.00"))
            .currentBalance(new BigDecimal("10000.00"))
            .cutDay(15)
            .status("active")
            .build();

        when(creditCardRepository.findByIdAndUserIdForUpdate("crd_oro_01", userId))
            .thenReturn(Optional.of(card));
        when(transactionRepository.findPotentialDuplicates(eq(userId), any(), any(), any()))
            .thenReturn(Collections.emptyList());

        CreateExpenseRequest request = new CreateExpenseRequest(
            "tx_loc_client_002",
            null,
            "crd_oro_01",
            "cat_electronica",
            "4500.00",
            "Monitor de trabajo",
            "Amazon México",
            "tarjeta_credito",
            LocalDate.of(2026, 10, 30)
        );

        ExpenseResponse response = expenseService.createExpense(userId, request);

        assertThat(response.status()).isEqualTo("completed");
        assertThat(response.updatedCardDebt()).isEqualTo("14500.00");
        assertThat(response.updatedAvailableCredit()).isEqualTo("35500.00");
        assertThat(response.updatedAccountBalance()).isNull();
        assertThat(card.getCurrentBalance()).isEqualByComparingTo("14500.00");
        verify(creditCardRepository).save(card);
    }

    @Test
    @DisplayName("Gasto con tarjeta es rechazado si supera el crédito disponible")
    void testCreditCardExpenseRejectedWhenInsufficientCredit() {
        CreditCardEntity card = CreditCardEntity.builder()
            .id("crd_oro_01")
            .userId(userId)
            .bank("BBVA")
            .name("BBVA Oro")
            .lastFour("1234")
            .creditLimit(new BigDecimal("10000.00"))
            .currentBalance(new BigDecimal("9500.00"))
            .cutDay(15)
            .status("active")
            .build();

        when(creditCardRepository.findByIdAndUserIdForUpdate("crd_oro_01", userId))
            .thenReturn(Optional.of(card));

        CreateExpenseRequest request = new CreateExpenseRequest(
            "tx_loc_client_003",
            null,
            "crd_oro_01",
            "cat_viajes",
            "1000.00",
            "Vuelo de emergencia",
            "Aeroméxico",
            "tarjeta_credito",
            LocalDate.of(2026, 10, 30)
        );

        assertThatThrownBy(() -> expenseService.createExpense(userId, request))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("Crédito insuficiente");
    }

    @Test
    @DisplayName("Gasto con importe cero o negativo es rechazado estrictamente")
    void testExpenseRejectedWhenAmountIsZeroOrNegative() {
        CreateExpenseRequest request = new CreateExpenseRequest(
            "tx_loc_client_004",
            "acc_01",
            null,
            "cat_comida",
            "0.00",
            "Gasto inválido",
            "Tienda",
            "debito",
            LocalDate.of(2026, 10, 30)
        );

        assertThatThrownBy(() -> expenseService.createExpense(userId, request))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("estrictamente mayor a cero");
    }
}
