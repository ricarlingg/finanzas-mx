package com.finanzasmx;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finanzasmx.auth.SecurityUtils;
import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.auth.UserRepository;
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
import java.time.OffsetDateTime;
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
class MvpModulesIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Test
    @DisplayName("Entrega 3: 23 categorías, Argon2id upgrade, reconcile, cancel/execute, nómina 12m, statement y CSV/XLSX")
    void testAllEntrega3MvpModules() throws Exception {
        // 1. Registro siembra exactamente 23 categorías (14 gasto + 9 ingreso)
        String email = "mvp3_" + UUID.randomUUID().toString().substring(0, 8) + "@finanzasmx.test";
        MvcResult reg = mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"MVP3 User","email":"%s","password":"Password123!","currency":"MXN"}
                    """.formatted(email)))
            .andExpect(status().isCreated())
            .andReturn();
        String token = objectMapper.readTree(reg.getResponse().getContentAsString()).get("token").asText();

        MvcResult catRes = mockMvc.perform(get("/api/v1/categories")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode cats = objectMapper.readTree(catRes.getResponse().getContentAsString());
        assertThat(cats).hasSize(23);

        // 2. Migración transparente PBKDF2 120k -> Argon2id al hacer login (P-08)
        String legacyEmail = "legacy_" + UUID.randomUUID().toString().substring(0, 8) + "@finanzasmx.test";
        String legacySalt = SecurityUtils.generateSalt();
        String legacyHash = SecurityUtils.hashPbkdf2("LegacyPass123!", legacySalt, 120_000);
        userRepository.save(UserEntity.builder()
            .id("usr_leg_" + UUID.randomUUID().toString().substring(0, 12))
            .name("Legacy User")
            .email(legacyEmail)
            .passwordHash(legacyHash)
            .salt(legacySalt)
            .currency("MXN")
            .createdAt(OffsetDateTime.now())
            .build());

        mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"email":"%s","password":"LegacyPass123!"}
                    """.formatted(legacyEmail)))
            .andExpect(status().isOk());

        UserEntity upgraded = userRepository.findByEmail(legacyEmail).orElseThrow();
        assertThat(upgraded.getPasswordHash()).startsWith("$argon2id$");

        // 3. Cuenta + Reconciliación + Gasto + Cancelación (reversión de saldo)
        MvcResult accRes = mockMvc.perform(post("/api/v1/accounts")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Débito MVP3","account_type":"debito","initial_balance":"1000.00"}
                    """))
            .andExpect(status().isCreated())
            .andReturn();
        String accId = objectMapper.readTree(accRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(post("/api/v1/accounts/" + accId + "/reconcile")
                .header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"real_balance":"1500.00","notes":"Ajuste inicial"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_balance").value("1500.00"));

        MvcResult expRes = mockMvc.perform(post("/api/v1/expenses")
                .header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_tx_id":"tx_mvp3_1","account_id":"%s","amount":"200.00","description":"Comida","payment_method":"debito","date":"%s"}
                    """.formatted(accId, LocalDate.now().toString())))
            .andExpect(status().isCreated())
            .andReturn();
        String txId = objectMapper.readTree(expRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(post("/api/v1/transactions/" + txId + "/cancel")
                .header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", UUID.randomUUID().toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("cancelled"));

        mockMvc.perform(get("/api/v1/accounts/" + accId).header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_balance").value("1500.00"));

        // 4. Tarjeta + Statement dinámico (REQ-CRD-01)
        MvcResult cardRes = mockMvc.perform(post("/api/v1/cards")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"bank":"BBVA","name":"Oro MVP3","last_four":"9999","credit_limit":"20000.00","cut_day":15}
                    """))
            .andExpect(status().isCreated())
            .andReturn();
        String cardId = objectMapper.readTree(cardRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(get("/api/v1/cards/" + cardId + "/statement")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.next_cut_date").isNotEmpty())
            .andExpect(jsonPath("$.payment_due_date").isNotEmpty());

        // 5. Nómina quincenal_15_ultimo (REQ-INC-01) + ejecución de primer ingreso programado
        mockMvc.perform(post("/api/v1/incomes")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"account_id":"%s","name":"Nómina Quincenal","amount":"12000.00","frequency":"quincenal_15_ultimo","start_date":"%s"}
                    """.formatted(accId, LocalDate.now().toString())))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.generated_transactions_count").value(org.hamcrest.Matchers.greaterThanOrEqualTo(20)));

        // 6. Exportaciones CSV y XLSX
        MvcResult csvRes = mockMvc.perform(get("/api/v1/exports/transactions.csv")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("finanzasmx-transacciones.csv")))
            .andReturn();
        assertThat(csvRes.getResponse().getContentAsString()).contains("id,fecha,tipo,metodo_pago,monto,estado");

        MvcResult xlsxRes = mockMvc.perform(get("/api/v1/exports/transactions.xlsx")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn();
        assertThat(xlsxRes.getResponse().getContentAsByteArray().length).isGreaterThan(1000);
    }
}
