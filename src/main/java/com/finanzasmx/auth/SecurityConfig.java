package com.finanzasmx.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.net.URI;
import java.time.OffsetDateTime;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final TokenAuthenticationFilter tokenAuthenticationFilter;
    private final ObjectMapper objectMapper;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(AbstractHttpConfigurer::disable)
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .headers(headers -> headers.frameOptions(HeadersConfigurer.FrameOptionsConfig::sameOrigin))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(
                    "/",
                    "/index.html",
                    "/styles.css",
                    "/app.js",
                    "/offline-db.js",
                    "/sw.js",
                    "/favicon.ico",
                    "/api/v1/auth/login",
                    "/api/v1/auth/demo-login",
                    "/api/v1/auth/register",
                    "/api/auth/login",
                    "/api/auth/demo-login",
                    "/api/auth/register",
                    "/v3/api-docs/**",
                    "/swagger-ui/**",
                    "/swagger-ui.html",
                    "/h2-console/**"
                ).permitAll()
                .anyRequest().authenticated()
            )
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
                    ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                        org.springframework.http.HttpStatus.UNAUTHORIZED,
                        "Acceso no autorizado: Token no provisto o inválido"
                    );
                    problem.setTitle("No Autorizado");
                    problem.setType(URI.create("https://api.finanzasmx.com/errors/unauthorized"));
                    problem.setInstance(URI.create(request.getRequestURI()));
                    problem.setProperty("code", "FIN_AUTH_401");
                    problem.setProperty("timestamp", OffsetDateTime.now());
                    objectMapper.writeValue(response.getOutputStream(), problem);
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
                    ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                        org.springframework.http.HttpStatus.FORBIDDEN,
                        "No tiene permisos para realizar esta operación"
                    );
                    problem.setTitle("Acceso denegado");
                    problem.setType(URI.create("https://api.finanzasmx.com/errors/forbidden"));
                    problem.setInstance(URI.create(request.getRequestURI()));
                    problem.setProperty("code", "FIN_AUTH_403");
                    problem.setProperty("timestamp", OffsetDateTime.now());
                    objectMapper.writeValue(response.getOutputStream(), problem);
                })
            )
            .addFilterBefore(tokenAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
