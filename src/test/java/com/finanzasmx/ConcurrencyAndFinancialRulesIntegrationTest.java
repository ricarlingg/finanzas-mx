package com.finanzasmx;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ConcurrencyAndFinancialRulesIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private String[] setupUserAndAccount(String emailPrefix, String initialBalance) throws Exception {
        String email = emailPrefix + "_" + UUID.randomUUID().toString().substring(0, 8) + "@finanzasmx.test";
        MvcResult reg = mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Conc User","email":"%s","password":"Password123!","currency":"MXN"}
                    """.formatted(email)))
            .andExpect(status().isCreated())
            .andReturn();

        String token = objectMapper.readTree(reg.getResponse().getContentAsString()).get("token").asText();
        MvcResult acc = mockMvc.perform(post("/api/v1/accounts")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Principal","account_type":"debito","initial_balance":"%s"}
                    """.formatted(initialBalance)))
            .andExpect(status().isCreated())
            .andReturn();

        String accId = objectMapper.readTree(acc.getResponse().getContentAsString()).get("id").asText();
        return new String[]{token, accId};
    }

    @Test
    @DisplayName("Concurrencia Idempotente: 8 hilos con la misma Idempotency-Key debitan la cuenta exactamente una vez")
    void testConcurrentIdenticalIdempotentExpense() throws Exception {
        String[] session = setupUserAndAccount("conc_idemp", "1000.00");
        String token = session[0];
        String accId = session[1];
        String sharedKey = UUID.randomUUID().toString();
        String payload = """
            {"client_tx_id":"tx_conc_1","account_id":"%s","amount":"150.00","description":"Gasto concurrente","payment_method":"debito","date":"2026-12-01"}
            """.formatted(accId);

        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            futures.add(pool.submit(() -> {
                ready.countDown();
                start.await();
                return mockMvc.perform(post("/api/v1/expenses")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", sharedKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                    .andReturn().getResponse().getStatus();
            }));
        }

        ready.await();
        start.countDown();

        int successCount = 0;
        for (Future<Integer> f : futures) {
            int code = f.get();
            assertThat(code).isIn(201, 409);
            if (code == 201) {
                successCount++;
            }
        }
        pool.shutdown();

        assertThat(successCount).isGreaterThanOrEqualTo(1);

        // El saldo final debe ser exactamente 1000.00 - 150.00 = 850.00 (NUNCA múltiple débito)
        MvcResult accRes = mockMvc.perform(get("/api/v1/accounts/" + accId)
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();
        String finalBalance = objectMapper.readTree(accRes.getResponse().getContentAsString()).get("current_balance").asText();
        assertThat(finalBalance).isEqualTo("850.00");
    }

    @Test
    @DisplayName("Concurrencia Cruzada: Transferencias opuestas simultáneas sin deadlock y suma invariante")
    void testConcurrentOpposingTransfersNoDeadlock() throws Exception {
        String[] session = setupUserAndAccount("conc_trf", "5000.00");
        String token = session[0];
        String accA = session[1];

        MvcResult accBRes = mockMvc.perform(post("/api/v1/accounts")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Secundaria","account_type":"ahorro","initial_balance":"5000.00"}
                    """))
            .andExpect(status().isCreated())
            .andReturn();
        String accB = objectMapper.readTree(accBRes.getResponse().getContentAsString()).get("id").asText();

        int pairs = 4; // 4 A->B de $100 y 4 B->A de $50 => suma total debe quedar invariante en $10,000.00
        ExecutorService pool = Executors.newFixedThreadPool(8);
        CountDownLatch ready = new CountDownLatch(8);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();

        for (int i = 0; i < pairs; i++) {
            futures.add(pool.submit((Callable<Integer>) () -> {
                ready.countDown();
                start.await();
                return mockMvc.perform(post("/api/v1/transfers")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"from_account_id":"%s","to_account_id":"%s","amount":"100.00","date":"2026-12-01"}
                            """.formatted(accA, accB)))
                    .andReturn().getResponse().getStatus();
            }));
            futures.add(pool.submit((Callable<Integer>) () -> {
                ready.countDown();
                start.await();
                return mockMvc.perform(post("/api/v1/transfers")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"from_account_id":"%s","to_account_id":"%s","amount":"50.00","date":"2026-12-01"}
                            """.formatted(accB, accA)))
                    .andReturn().getResponse().getStatus();
            }));
        }

        ready.await();
        start.countDown();

        for (Future<Integer> f : futures) {
            assertThat(f.get()).isEqualTo(201);
        }
        pool.shutdown();

        BigDecimal balA = new BigDecimal(objectMapper.readTree(mockMvc.perform(get("/api/v1/accounts/" + accA)
            .header("Authorization", "Bearer " + token)).andReturn().getResponse().getContentAsString())
            .get("current_balance").asText());
        BigDecimal balB = new BigDecimal(objectMapper.readTree(mockMvc.perform(get("/api/v1/accounts/" + accB)
            .header("Authorization", "Bearer " + token)).andReturn().getResponse().getContentAsString())
            .get("current_balance").asText());

        // Saldo neto: A = 5000 - 400 + 200 = 4800.00, B = 5000 + 400 - 200 = 5200.00
        assertThat(balA).isEqualByComparingTo("4800.00");
        assertThat(balB).isEqualByComparingTo("5200.00");
        assertThat(balA.add(balB)).isEqualByComparingTo("10000.00");
    }

    @Test
    @DisplayName("Concurrencia en Tarjeta: Límite de crédito $1,000.00 con 4 cargos simultáneos de $400.00 nunca se excede")
    void testConcurrentCardLimitEnforcement() throws Exception {
        String[] session = setupUserAndAccount("conc_card", "1000.00");
        String token = session[0];

        MvcResult cardRes = mockMvc.perform(post("/api/v1/cards")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"bank":"BBVA","name":"Limite Concurrente","last_four":"1111","credit_limit":"1000.00","cut_day":15}
                    """))
            .andExpect(status().isCreated())
            .andReturn();
        String cardId = objectMapper.readTree(cardRes.getResponse().getContentAsString()).get("id").asText();

        int threads = 4;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final int idx = i;
            futures.add(pool.submit(() -> {
                ready.countDown();
                start.await();
                return mockMvc.perform(post("/api/v1/expenses")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"client_tx_id":"tx_crd_%d","card_id":"%s","amount":"400.00","description":"Cargo","payment_method":"tarjeta_credito","date":"2026-12-01"}
                            """.formatted(idx, cardId)))
                    .andReturn().getResponse().getStatus();
            }));
        }

        ready.await();
        start.countDown();

        int approved = 0;
        int rejected = 0;
        for (Future<Integer> f : futures) {
            int status = f.get();
            if (status == 201) approved++;
            else if (status == 422) rejected++;
            else throw new AssertionError("Código inesperado: " + status);
        }
        pool.shutdown();

        assertThat(approved).isEqualTo(2);
        assertThat(rejected).isEqualTo(2);

        JsonNode finalCard = objectMapper.readTree(mockMvc.perform(get("/api/v1/cards/" + cardId)
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString());
        assertThat(finalCard.get("current_balance").asText()).isEqualTo("800.00");
        assertThat(finalCard.get("available_credit").asText()).isEqualTo("200.00");
    }
}
