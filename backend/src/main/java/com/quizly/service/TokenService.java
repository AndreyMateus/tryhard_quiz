package com.quizly.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

@Service
public class TokenService {
    public record Claims(String id, String email, String role, long expiresAt, int tokenVersion) {}
    private final ObjectMapper json;
    private final byte[] secret;

    public static final String DEFAULT_DEV_SECRET = "quizly-development-default-jwt-secret-key-32-bytes-minimum";

    public TokenService(ObjectMapper json, @Value("${quiz.jwt.secret:}") String secret) {
        this.json = json;
        String effective = (secret == null || secret.trim().length() < 32) ? DEFAULT_DEV_SECRET : secret.trim();
        this.secret = effective.getBytes(StandardCharsets.UTF_8);
    }

    public String create(Claims claims) {
        try {
            String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(json.writeValueAsBytes(claims));
            return payload + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(sign(payload));
        } catch (Exception exception) { throw new IllegalStateException("Não foi possível criar token", exception); }
    }

    public Claims verify(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 2 || !java.security.MessageDigest.isEqual(sign(parts[0]), Base64.getUrlDecoder().decode(parts[1]))) return null;
            Claims claims = json.readValue(Base64.getUrlDecoder().decode(parts[0]), Claims.class);
            return claims.expiresAt() > Instant.now().getEpochSecond() ? claims : null;
        } catch (Exception exception) { return null; }
    }

    private byte[] sign(String value) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret, "HmacSHA256"));
        return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
    }
}


