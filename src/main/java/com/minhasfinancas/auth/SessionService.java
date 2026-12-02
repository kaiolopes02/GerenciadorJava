package com.minhasfinancas.auth;

import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class SessionService {

    static final Duration ANON_IDLE = Duration.ofDays(7);
    static final Duration ANON_ABSOLUTE = Duration.ofDays(30);
    static final Duration GOOGLE_IDLE = Duration.ofDays(7);
    static final Duration GOOGLE_ABSOLUTE = Duration.ofDays(30);

    private static final Duration CACHE_TTL = Duration.ofSeconds(15);
    private static final Duration TOUCH_EVERY = Duration.ofSeconds(60);

    private final Store store;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    private record Cached(String userId, String kind, Instant createdAt, Instant idleExpiresAt,
                          Instant absoluteExpiresAt, Instant cachedAt, Instant lastTouch) {}

    public record SessionInfo(String userId, String kind, String token) {}

    public SessionService(Store store) {
        this.store = store;
    }

    public String create(String userId, String kind) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant now = Instant.now();
        boolean google = "google".equals(kind);
        Instant idle = now.plus(google ? GOOGLE_IDLE : ANON_IDLE);
        Instant absolute = now.plus(google ? GOOGLE_ABSOLUTE : ANON_ABSOLUTE);

        store.put("sessions", hash(token), Map.of(
                "userId", userId,
                "kind", kind,
                "createdAt", now.toString(),
                "lastActiveAt", now.toString(),
                "idleExpiresAt", idle.toString(),
                "absoluteExpiresAt", absolute.toString()
        ));
        cache.put(hash(token), new Cached(userId, kind, now, idle, absolute, now, now));
        return token;
    }

    public Optional<SessionInfo> resolve(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        String key = hash(token);
        Instant now = Instant.now();
        Cached cached = cache.get(key);
        if (cached != null && cached.cachedAt.plus(CACHE_TTL).isAfter(now)) {
            if (now.isAfter(cached.idleExpiresAt) || now.isAfter(cached.absoluteExpiresAt)) {
                revoke(token);
                return Optional.empty();
            }
            if (now.isAfter(cached.lastTouch.plus(TOUCH_EVERY))) {
                touch(key, cached, now);
            }
            return Optional.of(new SessionInfo(cached.userId, cached.kind, token));
        }

        Optional<Map<String, Object>> found = store.get("sessions", key);
        if (found.isEmpty()) return Optional.empty();
        Map<String, Object> doc = found.get();
        Instant idle = Instant.parse(Docs.str(doc, "idleExpiresAt"));
        Instant absolute = Instant.parse(Docs.str(doc, "absoluteExpiresAt"));
        if (now.isAfter(idle) || now.isAfter(absolute)) {
            revoke(token);
            return Optional.empty();
        }
        String userId = Docs.str(doc, "userId");
        String kind = Docs.str(doc, "kind", "anonymous");
        cache.put(key, new Cached(userId, kind, Instant.parse(Docs.str(doc, "createdAt")), idle, absolute, now, now));
        return Optional.of(new SessionInfo(userId, kind, token));
    }

    private void touch(String key, Cached cached, Instant now) {
        boolean google = "google".equals(cached.kind);
        Instant idle = now.plus(google ? GOOGLE_IDLE : ANON_IDLE);
        try {
            store.put("sessions", key, Map.of(
                    "userId", cached.userId,
                    "kind", cached.kind,
                    "createdAt", cached.createdAt.toString(),
                    "lastActiveAt", now.toString(),
                    "idleExpiresAt", idle.toString(),
                    "absoluteExpiresAt", cached.absoluteExpiresAt.toString()
            ));
        } catch (RuntimeException ignored) {
            // Falha de refresh não deve derrubar a requisição.
        }
        cache.put(key, new Cached(cached.userId, cached.kind, cached.createdAt, idle, cached.absoluteExpiresAt, now, now));
    }

    public void revoke(String token) {
        if (token == null) return;
        cache.remove(hash(token));
        store.delete("sessions", hash(token));
    }

    public void revokeAllForUser(String userId) {
        for (Map<String, Object> session : store.query("sessions", Map.of("userId", userId),
                null, null, null, null, false, null)) {
            store.delete("sessions", Docs.str(session, "id"));
        }
        // Sem isso, a sessão revogada continua valendo no cache por até 15s.
        cache.entrySet().removeIf(entry -> entry.getValue().userId().equals(userId));
    }

    public static String hash(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
