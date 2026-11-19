package com.finanzasmx;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class FinanzasMxApplicationTests {

    @Test
    @DisplayName("El contexto de Spring Boot levanta correctamente con el perfil de test")
    void contextLoads() {
    }
}
