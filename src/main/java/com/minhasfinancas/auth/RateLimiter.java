package com.minhasfinancas.auth;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Janela deslizante em memória. Instância única: no Render Free há um processo
 * só. Se escalar para múltiplas instâncias, trocar por um contador compartilhado.
 */
@Service
public class RateLimiter {

    private static final int MAX_KEYS = 50_000;

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public boolean allow(String key, int limit, Duration window) {
        return allow(key, limit, window, 1);
    }

    public boolean allow(String key, int limit, Duration window, int cost) {
        if (limit <= 0) return true;
        int units = Math.max(1, cost);
        long now = System.currentTimeMillis();
        long cutoff = now - window.toMillis();
        Deque<Long> deque = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst() < cutoff) {
                deque.pollFirst();
            }
            if (deque.size() + units > limit) return false;
            for (int i = 0; i < units; i++) deque.addLast(now);
        }
        if (hits.size() > MAX_KEYS) cleanup(cutoff);
        return true;
    }

    private void cleanup(long cutoff) {
        hits.entrySet().removeIf(entry -> {
            Deque<Long> deque = entry.getValue();
            synchronized (deque) {
                return deque.isEmpty() || deque.peekLast() < cutoff;
            }
        });
    }

    public long retryAfterSeconds(int limit, Duration window) {
        return Math.max(1, window.toSeconds() / Math.max(1, limit));
    }

    public static Instant now() {
        return Instant.now();
    }
}
