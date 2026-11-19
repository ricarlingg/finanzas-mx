package com.finanzasmx.auth;

import com.finanzasmx.common.BusinessException;
import com.finanzasmx.common.UnauthorizedException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final UserSessionRepository userSessionRepository;

    private static final long SESSION_EXPIRATION_DAYS = 30;

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByEmail(request.email())) {
            throw new BusinessException("El correo electrónico ya está registrado", HttpStatus.CONFLICT);
        }

        String salt = SecurityUtils.generateSalt();
        String passwordHash = SecurityUtils.hashPassword(request.password(), salt);
        String userId = "usr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);

        UserEntity user = UserEntity.builder()
            .id(userId)
            .name(request.name())
            .email(request.email().toLowerCase().trim())
            .passwordHash(passwordHash)
            .salt(salt)
            .currency(request.currency() != null ? request.currency() : "MXN")
            .createdAt(OffsetDateTime.now())
            .build();

        userRepository.save(user);
        return createSession(user);
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        UserEntity user = userRepository.findByEmail(request.email().toLowerCase().trim())
            .orElseThrow(() -> new UnauthorizedException("Credenciales inválidas"));

        if (!SecurityUtils.verifyPassword(request.password(), user.getSalt(), user.getPasswordHash())) {
            throw new UnauthorizedException("Credenciales inválidas");
        }

        return createSession(user);
    }

    @Transactional
    public AuthResponse demoLogin() {
        String demoEmail = "demo@finanzasmx.com";
        Optional<UserEntity> existingUser = userRepository.findByEmail(demoEmail);

        UserEntity user;
        if (existingUser.isPresent()) {
            user = existingUser.get();
        } else {
            String salt = SecurityUtils.generateSalt();
            String passwordHash = SecurityUtils.hashPassword("DemoPassword123!", salt);
            String userId = "usr_demo_" + UUID.randomUUID().toString().replace("-", "").substring(0, 15);

            user = UserEntity.builder()
                .id(userId)
                .name("Usuario Demo Finanzas MX")
                .email(demoEmail)
                .passwordHash(passwordHash)
                .salt(salt)
                .currency("MXN")
                .createdAt(OffsetDateTime.now())
                .build();

            user = userRepository.save(user);
        }

        return createSession(user);
    }

    @Transactional
    public void logout(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return;
        }
        String tokenHash = SecurityUtils.sha256Hex(rawToken);
        userSessionRepository.deleteByTokenHash(tokenHash);
    }

    @Transactional(readOnly = true)
    public Optional<UserEntity> validateToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return Optional.empty();
        }
        String tokenHash = SecurityUtils.sha256Hex(rawToken);
        return userSessionRepository.findByTokenHash(tokenHash)
            .filter(session -> session.getExpiresAt().isAfter(OffsetDateTime.now()))
            .flatMap(session -> userRepository.findById(session.getUserId()));
    }

    private AuthResponse createSession(UserEntity user) {
        String rawToken = SecurityUtils.generateOpaqueToken();
        String tokenHash = SecurityUtils.sha256Hex(rawToken);
        OffsetDateTime expiresAt = OffsetDateTime.now().plusDays(SESSION_EXPIRATION_DAYS);

        UserSessionEntity session = UserSessionEntity.builder()
            .tokenHash(tokenHash)
            .userId(user.getId())
            .createdAt(OffsetDateTime.now())
            .expiresAt(expiresAt)
            .build();

        userSessionRepository.save(session);

        return new AuthResponse(rawToken, expiresAt, UserProfileResponse.fromEntity(user));
    }
}
