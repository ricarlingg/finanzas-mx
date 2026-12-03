package com.finanzasmx.auth;

import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.UUID;

public final class SecurityUtils {

    private static final int PBKDF2_ITERATIONS_210K = 210_000;
    private static final int PBKDF2_ITERATIONS_120K = 120_000;
    private static final int KEY_LENGTH = 256;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final Argon2PasswordEncoder ARGON2_ENCODER =
        new Argon2PasswordEncoder(16, 32, 1, 16384, 2);

    private SecurityUtils() {
    }

    public static String generateSalt() {
        byte[] salt = new byte[16];
        SECURE_RANDOM.nextBytes(salt);
        return HexFormat.of().formatHex(salt);
    }

    public static String hashArgon2id(String password) {
        return ARGON2_ENCODER.encode(password);
    }

    public static boolean isArgon2id(String storedHash) {
        return storedHash != null && storedHash.startsWith("$argon2id$");
    }

    public static String hashPassword(String password, String saltHex) {
        return hashPbkdf2(password, saltHex, PBKDF2_ITERATIONS_210K);
    }

    public static String hashPbkdf2(String password, String saltHex, int iterations) {
        try {
            byte[] saltBytes = HexFormat.of().parseHex(saltHex);
            SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), saltBytes, iterations, KEY_LENGTH);
            byte[] hash = skf.generateSecret(spec).getEncoded();
            return HexFormat.of().formatHex(hash);
        } catch (Exception e) {
            throw new RuntimeException("Error al generar hash de contraseña", e);
        }
    }

    public static boolean verifyPassword(String password, String saltHex, String expectedHash) {
        if (password == null || expectedHash == null) {
            return false;
        }
        if (isArgon2id(expectedHash)) {
            return ARGON2_ENCODER.matches(password, expectedHash);
        }
        if (saltHex == null || saltHex.isBlank()) {
            return false;
        }
        if (constantTimeEquals(hashPbkdf2(password, saltHex, PBKDF2_ITERATIONS_210K), expectedHash)) {
            return true;
        }
        return constantTimeEquals(hashPbkdf2(password, saltHex, PBKDF2_ITERATIONS_120K), expectedHash);
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
            a.getBytes(StandardCharsets.UTF_8),
            b.getBytes(StandardCharsets.UTF_8)
        );
    }

    public static String generateOpaqueToken() {
        return "tok_" + UUID.randomUUID().toString().replace("-", "")
            + UUID.randomUUID().toString().replace("-", "");
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("SHA-256 no disponible", e);
        }
    }
}
