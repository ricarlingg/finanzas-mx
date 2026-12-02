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

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SyncIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    @DisplayName("REM-09: Lote de 10 transacciones offline + rechazo parcial + conflicto P-11 + replay + pull incremental con tombstones")
    void testFullOfflineOnlineSyncLifecycle() throws Exception {
        String email = "sync_" + UUID.randomUUID().toString().substring(0, 8) + "@finanzasmx.test";
        MvcResult reg = mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Sync User","email":"%s","password":"Password123!","currency":"MXN"}
                    """.formatted(email)))
            .andExpect(status().isCreated())
            .andReturn();
        String token = objectMapper.readTree(reg.getResponse().getContentAsString()).get("token").asText();

        // Verificar /api/v1/sync/status
        mockMvc.perform(get("/api/v1/sync/status")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("OPERATIONAL"))
            .andExpect(jsonPath("$.active_sessions_count").value(1));

        // 1. Crear cuenta base
        MvcResult accRes = mockMvc.perform(post("/api/v1/accounts")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"Cuenta Sync","account_type":"debito","initial_balance":"5000.00"}
                    """))
            .andExpect(status().isCreated())
            .andReturn();
        String accId = objectMapper.readTree(accRes.getResponse().getContentAsString()).get("id").asText();

        // 2. Construir lote con:
        //    - 1 cuenta temporal + 10 gastos offline (el primero usando el temporary_id de la cuenta)
        //    - 1 gasto inválido (importe "0.00") -> REJECTED (NO debe hacer rollback de los 10 válidos)
        List<String> mutations = new ArrayList<>();
        String tmpAccId = "tmp_acc_" + UUID.randomUUID().toString().substring(0, 8);
        String tmpAccMutId = UUID.randomUUID().toString();
        String tmpAccKey = UUID.randomUUID().toString();
        mutations.add("""
            {"mutation_id":"%s","entity_name":"account","operation_type":"CREATE","idempotency_key":"%s","payload":{"temporary_id":"%s","name":"Efectivo Offline","account_type":"efectivo","initial_balance":"1000.00"}}
            """.formatted(tmpAccMutId, tmpAccKey, tmpAccId));

        String firstTxKey = UUID.randomUUID().toString();
        String firstTxMutId = UUID.randomUUID().toString();
        for (int i = 0; i < 10; i++) {
            String mutId = (i == 0) ? firstTxMutId : UUID.randomUUID().toString();
            String idemKey = (i == 0) ? firstTxKey : UUID.randomUUID().toString();
            String targetAccount = (i == 0) ? tmpAccId : accId;
            String method = (i == 0) ? "efectivo" : "debito";
            mutations.add("""
                {"mutation_id":"%s","entity_name":"transaction","operation_type":"CREATE","idempotency_key":"%s","payload":{"client_tx_id":"tx_off_%d","account_id":"%s","amount":"100.00","description":"Offline %d","payment_method":"%s","date":"2026-12-01"}}
                """.formatted(mutId, idemKey, i, targetAccount, i, method));
        }

        String badMutId = UUID.randomUUID().toString();
        mutations.add("""
            {"mutation_id":"%s","entity_name":"transaction","operation_type":"CREATE","idempotency_key":"%s","payload":{"client_tx_id":"tx_bad","account_id":"%s","amount":"0.00","description":"Inválido","payment_method":"debito","date":"2026-12-01"}}
            """.formatted(badMutId, UUID.randomUUID().toString(), accId));

        MvcResult batchRes = mockMvc.perform(post("/api/v1/sync/batch")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_id":"mobile_android_test","mutations":[%s]}
                    """.formatted(String.join(",", mutations))))
            .andExpect(status().isOk())
            .andReturn();

        JsonNode batchJson = objectMapper.readTree(batchRes.getResponse().getContentAsString());
        JsonNode results = batchJson.get("results");
        assertThat(results).hasSize(12);
        assertThat(results.get(0).get("status").asText()).isEqualTo("APPLIED");
        String canonicalTmpAccId = results.get(0).get("canonical_id").asText();
        assertThat(canonicalTmpAccId).startsWith("acc_");

        for (int i = 1; i <= 10; i++) {
            assertThat(results.get(i).get("status").asText()).isEqualTo("APPLIED");
            assertThat(results.get(i).get("canonical_id").asText()).startsWith("tx_");
        }
        assertThat(results.get(11).get("status").asText()).isEqualTo("REJECTED");

        String secondTxCanonicalId = results.get(2).get("canonical_id").asText();

        // Verificar saldos reales persistidos tras el lote mixto:
        // accId: 5000.00 - 9 * 100.00 = 4100.00
        // canonicalTmpAccId: 1000.00 - 100.00 = 900.00
        mockMvc.perform(get("/api/v1/accounts/" + accId).header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_balance").value("4100.00"));
        mockMvc.perform(get("/api/v1/accounts/" + canonicalTmpAccId).header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_balance").value("900.00"));

        // 3. Reenvío idempotente de firstTxKey -> IDEMPOTENT_REPLAY preservando temporary_id, canonical_id y server_version
        mockMvc.perform(post("/api/v1/sync/batch")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_id":"mobile_android_test","mutations":[
                      {"mutation_id":"%s","entity_name":"transaction","operation_type":"CREATE","idempotency_key":"%s","payload":{"client_tx_id":"tx_off_0","account_id":"%s","amount":"100.00","description":"Offline 0","payment_method":"efectivo","date":"2026-12-01"}}
                    ]}
                    """.formatted(firstTxMutId, firstTxKey, canonicalTmpAccId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.results[0].status").value("IDEMPOTENT_REPLAY"))
            .andExpect(jsonPath("$.results[0].temporary_id").value("tx_off_0"))
            .andExpect(jsonPath("$.results[0].canonical_id").value(results.get(1).get("canonical_id").asText()))
            .andExpect(jsonPath("$.results[0].server_version").value(1));

        // 4. Conflicto multi-dispositivo (P-11): actualizar con base_version=1 (sube a 2), luego otro dispositivo intenta con base_version=1 -> REQUIRES_RESOLUTION
        mockMvc.perform(post("/api/v1/sync/batch")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_id":"device_A","mutations":[
                      {"mutation_id":"%s","entity_name":"transaction","operation_type":"UPDATE","entity_id":"%s","base_version":1,"idempotency_key":"%s","payload":{"description":"Editado por A"}}
                    ]}
                    """.formatted(UUID.randomUUID(), secondTxCanonicalId, UUID.randomUUID())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.results[0].status").value("APPLIED"))
            .andExpect(jsonPath("$.results[0].server_version").value(2));

        mockMvc.perform(post("/api/v1/sync/batch")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_id":"device_B","mutations":[
                      {"mutation_id":"%s","entity_name":"transaction","operation_type":"UPDATE","entity_id":"%s","base_version":1,"idempotency_key":"%s","payload":{"description":"Editado obsoleto B"}}
                    ]}
                    """.formatted(UUID.randomUUID(), secondTxCanonicalId, UUID.randomUUID())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.results[0].status").value("REQUIRES_RESOLUTION"))
            .andExpect(jsonPath("$.results[0].server_version").value(2))
            .andExpect(jsonPath("$.results[0].server_state.description").value("Editado por A"));

        // 5. Baja lógica (DELETE) y verificación de incremental sync/pull con tombstones
        OffsetDateTime beforeDelete = OffsetDateTime.now(ZoneOffset.UTC).minusSeconds(2);
        mockMvc.perform(post("/api/v1/sync/batch")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"client_id":"device_A","mutations":[
                      {"mutation_id":"%s","entity_name":"transaction","operation_type":"DELETE","entity_id":"%s","base_version":2,"idempotency_key":"%s","payload":{}}
                    ]}
                    """.formatted(UUID.randomUUID(), secondTxCanonicalId, UUID.randomUUID())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.results[0].status").value("APPLIED"));

        mockMvc.perform(get("/api/v1/sync/pull")
                .param("since_timestamp", beforeDelete.toString())
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.tombstones[0].entity_name").value("transaction"))
            .andExpect(jsonPath("$.tombstones[0].id").value(secondTxCanonicalId));
    }
}
