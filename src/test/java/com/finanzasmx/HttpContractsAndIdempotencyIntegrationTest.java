package com.finanzasmx;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finanzasmx.transactions.CategoryEntity;
import com.finanzasmx.transactions.CategoryRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HttpContractsAndIdempotencyIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CategoryRepository categoryRepository;

    private record TestSession(String token, String userId) {}

    private TestSession registerUser(String prefix) throws Exception {
        String email = prefix + "_" + UUID.randomUUID().toString().substring(0, 8) + "@finanzasmx.test";
        String body = """
            {"name":"Usuario Prueba","email":"%s","password":"Password123!","currency":"MXN"}
            """.formatted(email);

        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andReturn();

        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return new TestSession(json.get("token").asText(), json.get("user").get("id").asText());
    }

    private String createAccount(String token, String name, String type, String balance) throws Exception {
        String body = """
            {"name":"%s","account_type":"%s","initial_balance":"%s"}
            """.formatted(name, type, balance);
        MvcResult res = mockMvc.perform(post("/api/v1/accounts")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.current_balance").isString())
            .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private String createCard(String token, String name, String limit, String balance) throws Exception {
        String body = """
            {"bank":"BBVA","name":"%s","last_four":"4321","credit_limit":"%s","cut_day":15,"initial_balance":"%s"}
            """.formatted(name, limit, balance);
        MvcResult res = mockMvc.perform(post("/api/v1/cards")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.credit_limit").isString())
            .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    @Test
    @DisplayName("ADR-REM-01/05: Rechaza flotantes binarios JSON en Fase 4, devuelve snake_case decimal strings y RFC 9457 en 404/401/405")
    void testJsonContractsAndProblemDetail() throws Exception {
        TestSession user = registerUser("contracts");
        String acc1 = createAccount(user.token(), "Cuenta A", "debito", "5000.00");
        String acc2 = createAccount(user.token(), "Cuenta B", "ahorro", "1000.00");
        String cardId = createCard(user.token(), "Oro", "20000.00", "2000.00");

        CategoryEntity cat = CategoryEntity.builder()
            .id("cat_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12))
            .userId(user.userId())
            .name("Supermercado")
            .type("expense")
            .build();
        categoryRepository.save(cat);

        // 1. Ruta desconocida -> 404 ProblemDetail (no 500)
        mockMvc.perform(get("/api/v1/modulo-inexistente")
                .header("Authorization", "Bearer " + user.token()))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.status").value(404))
            .andExpect(jsonPath("$.code").value("FIN_HTTP_404"))
            .andExpect(jsonPath("$.title").isNotEmpty());

        // 2. Sin autenticación -> 401 ProblemDetail
        mockMvc.perform(get("/api/v1/accounts"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401));

        // 3. Flotante JSON unquoted en transferencia, gasto, cuenta y tarjeta -> 400 Bad Request
        mockMvc.perform(post("/api/v1/transfers")
                .header("Authorization", "Bearer " + user.token())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"from_account_id":"%s","to_account_id":"%s","amount":120.50,"date":"2026-12-01"}
                    """.formatted(acc1, acc2)))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FIN_REQ_INVALID_FORMAT"));

        mockMvc.perform(post("/api/v1/expenses")
                .header("Authorization", "Bearer " + user.token())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_tx_id":"tx_flt","account_id":"%s","amount":120.55,"description":"Float","payment_method":"debito","date":"2026-12-01"}
                    """.formatted(acc1)))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FIN_REQ_INVALID_FORMAT"));

        mockMvc.perform(post("/api/v1/accounts")
                .header("Authorization", "Bearer " + user.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"FloatAcc","account_type":"debito","initial_balance":5000.25}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FIN_REQ_INVALID_FORMAT"));

        mockMvc.perform(post("/api/v1/cards")
                .header("Authorization", "Bearer " + user.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"bank":"BBVA","name":"FloatCrd","last_four":"1234","credit_limit":50000.25,"cut_day":15}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FIN_REQ_INVALID_FORMAT"));

        // 3b. Método HTTP no soportado -> 405 ProblemDetail
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/v1/accounts")
                .header("Authorization", "Bearer " + user.token()))
            .andExpect(status().isMethodNotAllowed())
            .andExpect(jsonPath("$.code").value("FIN_HTTP_405"));

        // 4. Transferencia válida con string decimal -> snake_case y decimal strings exactos
        mockMvc.perform(post("/api/v1/transfers")
                .header("Authorization", "Bearer " + user.token())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"from_account_id":"%s","to_account_id":"%s","amount":"4600.00","date":"2026-12-01","notes":"Traspaso"}
                    """.formatted(acc1, acc2)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.amount").value("4600.00"))
            .andExpect(jsonPath("$.from_account_balance").value("400.00"))
            .andExpect(jsonPath("$.to_account_balance").value("5600.00"))
            .andExpect(jsonPath("$.low_balance_alert").value(true));

        // 5. Presupuesto y Dashboard emiten strings decimales en snake_case y aceptan month_year
        String ym = YearMonth.now().toString();
        mockMvc.perform(post("/api/v1/budgets")
                .header("Authorization", "Bearer " + user.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Súper","category_id":"%s","limit_amount":"3000.00","month_year":"%s"}
                    """.formatted(cat.getId(), ym)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.limit_amount").value("3000.00"))
            .andExpect(jsonPath("$.spent_amount").value("0.00"));

        mockMvc.perform(get("/api/v1/analytics/dashboard")
                .param("month_year", ym)
                .header("Authorization", "Bearer " + user.token()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.total_assets").value("6000.00"))
            .andExpect(jsonPath("$.total_liabilities").value("2000.00"))
            .andExpect(jsonPath("$.net_worth").value("4000.00"))
            .andExpect(jsonPath("$.total_available_credit").value("18000.00"));

        // 6. Tarjeta con campos sensibles CVV/PAN rechazados -> FIN_SEC_CRD_004
        mockMvc.perform(post("/api/v1/cards")
                .header("Authorization", "Bearer " + user.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"bank":"BBVA","name":"Mala","last_four":"1234","credit_limit":"10000.00","cut_day":10,"cvv":"999"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FIN_SEC_CRD_004"));

        mockMvc.perform(post("/api/v1/cards")
                .header("Authorization", "Bearer " + user.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"bank":"BBVA","name":"4152 3138 1234 5678","last_four":"5678","credit_limit":"10000.00","cut_day":10}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FIN_SEC_CRD_004"));

        assertThat(cardId).isNotBlank();
    }

    @Test
    @DisplayName("ADR-REM-02: Idempotencia obligatoria, replay exacto, 409 en payload distinto y aislamiento por usuario")
    void testIdempotencyAcrossWriteEndpoints() throws Exception {
        TestSession userA = registerUser("idempA");
        TestSession userB = registerUser("idempB");

        String accA1 = createAccount(userA.token(), "A1", "debito", "10000.00");
        String accA2 = createAccount(userA.token(), "A2", "ahorro", "1000.00");
        String cardA = createCard(userA.token(), "CardA", "30000.00", "2000.00");
        String accB1 = createAccount(userB.token(), "B1", "debito", "5000.00");

        // 1. Falta Idempotency-Key -> 400 FIN_IDEMP_MISSING
        mockMvc.perform(post("/api/v1/transfers")
                .header("Authorization", "Bearer " + userA.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"from_account_id":"%s","to_account_id":"%s","amount":"100.00","date":"2026-12-01"}
                    """.formatted(accA1, accA2)))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FIN_IDEMP_MISSING"));

        // 2. Misma Idempotency-Key en transferencia repetida -> replay sin doble cargo
        String trfKey = UUID.randomUUID().toString();
        String trfPayload = """
            {"from_account_id":"%s","to_account_id":"%s","amount":"500.00","date":"2026-12-01","notes":"Idemp"}
            """.formatted(accA1, accA2);

        MvcResult firstTrf = mockMvc.perform(post("/api/v1/transfers")
                .header("Authorization", "Bearer " + userA.token())
                .header("Idempotency-Key", trfKey)
                .contentType(MediaType.APPLICATION_JSON)
                .content(trfPayload))
            .andExpect(status().isCreated())
            .andReturn();

        mockMvc.perform(post("/api/v1/transfers")
                .header("Authorization", "Bearer " + userA.token())
                .header("Idempotency-Key", trfKey)
                .contentType(MediaType.APPLICATION_JSON)
                .content(trfPayload))
            .andExpect(status().isCreated())
            .andExpect(header().string("X-Idempotency-Replayed", "true"))
            .andExpect(jsonPath("$.id").value(objectMapper.readTree(firstTrf.getResponse().getContentAsString()).get("id").asText()));

        // Verificar saldo quedó en 9500.00 (un solo débito de 500.00)
        mockMvc.perform(get("/api/v1/accounts/" + accA1)
                .header("Authorization", "Bearer " + userA.token()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_balance").value("9500.00"));

        // 3. Reutilizar clave con payload diferente -> 409 FIN_IDEMP_PAYLOAD_MISMATCH
        mockMvc.perform(post("/api/v1/transfers")
                .header("Authorization", "Bearer " + userA.token())
                .header("Idempotency-Key", trfKey)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"from_account_id":"%s","to_account_id":"%s","amount":"999.00","date":"2026-12-01"}
                    """.formatted(accA1, accA2)))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("FIN_IDEMP_PAYLOAD_MISMATCH"));

        // 4. Otro usuario (User B) usando exactamente la misma clave UUID -> permitido (aislamiento por user_id)
        mockMvc.perform(post("/api/v1/expenses")
                .header("Authorization", "Bearer " + userB.token())
                .header("Idempotency-Key", trfKey)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_tx_id":"tx_b_1","account_id":"%s","amount":"250.00","description":"Café","payment_method":"debito","date":"2026-12-01"}
                    """.formatted(accB1)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.updated_account_balance").value("4750.00"));

        // 5. MSI purchase + early-payoff HTTP e idempotencia
        String msiKey = UUID.randomUUID().toString();
        String futureDate = LocalDate.now().plusMonths(1).toString();
        MvcResult msiRes = mockMvc.perform(post("/api/v1/msi/purchases")
                .header("Authorization", "Bearer " + userA.token())
                .header("Idempotency-Key", msiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"card_id":"%s","name":"TV","total_amount":"100.00","purchase_date":"%s","total_months":3,"first_installment_date":"%s"}
                    """.formatted(cardA, LocalDate.now().toString(), futureDate)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.installments[2].amount").value("33.34"))
            .andExpect(jsonPath("$.installments[0].payment_origin").value("unpaid"))
            .andReturn();

        String purchaseId = objectMapper.readTree(msiRes.getResponse().getContentAsString()).get("id").asText();

        String payoffKey = UUID.randomUUID().toString();
        mockMvc.perform(post("/api/v1/msi/purchases/" + purchaseId + "/early-payoff")
                .header("Authorization", "Bearer " + userA.token())
                .header("Idempotency-Key", payoffKey)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"from_account_id":"%s","payment_date":"%s"}
                    """.formatted(accA1, LocalDate.now().toString())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("completed"))
            .andExpect(jsonPath("$.remaining_debt").value("0.00"))
            .andExpect(jsonPath("$.installments[0].payment_origin").value("early_settlement"));

        // Replay del early-payoff debe devolver 200 cached y no cobrar dos veces ni fallar FIN_MSI_ALREADY_SETTLED
        mockMvc.perform(post("/api/v1/msi/purchases/" + purchaseId + "/early-payoff")
                .header("Authorization", "Bearer " + userA.token())
                .header("Idempotency-Key", payoffKey)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"from_account_id":"%s","payment_date":"%s"}
                    """.formatted(accA1, LocalDate.now().toString())))
            .andExpect(status().isOk())
            .andExpect(header().string("X-Idempotency-Replayed", "true"));

        // Saldo de accA1: 9500.00 - 100.00 (early payoff único) = 9400.00
        mockMvc.perform(get("/api/v1/accounts/" + accA1)
                .header("Authorization", "Bearer " + userA.token()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_balance").value("9400.00"));

        // 6. IDOR: User B intenta leer la cuenta de User A -> 404
        mockMvc.perform(get("/api/v1/accounts/" + accA1)
                .header("Authorization", "Bearer " + userB.token()))
            .andExpect(status().isNotFound());
    }
}
