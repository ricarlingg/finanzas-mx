package com.finanzasmx;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Punto de entrada principal para el Monolito Modular de Finanzas MX.
 * 
 * Basado en Java 21 LTS y Spring Boot 3.3.5.
 * Proporciona el backend autoritativo para clientes Web, iOS y Android.
 */
@SpringBootApplication
@EnableScheduling
public class FinanzasMxApplication {

    public static void main(String[] args) {
        SpringApplication.run(FinanzasMxApplication.class, args);
    }
}
