package com.minhasfinancas;

import com.minhasfinancas.auth.RateLimiter;
import com.minhasfinancas.debts.DebtService;
import com.minhasfinancas.goals.GoalService;
import com.minhasfinancas.security.SecurityFilter;
import com.minhasfinancas.store.InMemoryStore;
import com.minhasfinancas.store.Store;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

class SecurityUnitTest {

    @Test
    void rateLimiterChargesBackendCost() {
        RateLimiter limiter = new RateLimiter();
        assertThat(limiter.allow("k", 2, Duration.ofMinutes(1), 3)).isFalse();
        assertThat(limiter.allow("k", 2, Duration.ofMinutes(1), 2)).isTrue();
        assertThat(limiter.allow("k", 2, Duration.ofMinutes(1), 1)).isFalse();
    }

    @Test
    void forwardedForUsesLastHopSoClientCannotSpoofRateLimitKey() {
        assertThat(SecurityFilter.lastForwardedIp("1.2.3.4, 9.9.9.9", "10.0.0.1"))
                .isEqualTo("9.9.9.9");
        assertThat(SecurityFilter.lastForwardedIp("  ", "10.0.0.1")).isEqualTo("10.0.0.1");
    }

    @Test
    void goalListUsesOneChildQuery() {
        CountingStore store = new CountingStore();
        GoalService goals = new GoalService(store);
        for (int i = 0; i < 20; i++) {
            Map<String, Object> goal = goals.create("owner", "g" + i, 10_000L, null);
            goals.deposit("owner", (String) goal.get("id"), 500L, "2026-11-01", null);
            goals.deposit("owner", (String) goal.get("id"), 500L, "2026-11-02", null);
        }

        store.queries = 0;
        List<Map<String, Object>> list = goals.list("owner");

        assertThat(list).hasSize(20);
        assertThat(list.get(0).get("depositCount")).isEqualTo(2);
        assertThat(store.queries).isEqualTo(2);
    }

    @Test
    void debtListUsesOneChildQuery() {
        CountingStore store = new CountingStore();
        DebtService debts = new DebtService(store);
        for (int i = 0; i < 20; i++) {
            Map<String, Object> debt = debts.create("owner", "d" + i, "payable", 10_000L, null);
            debts.pay("owner", (String) debt.get("id"), 500L, "2026-11-01", null);
        }

        store.queries = 0;
        List<Map<String, Object>> list = debts.list("owner", null);

        assertThat(list).hasSize(20);
        assertThat(list.get(0).get("paymentCount")).isEqualTo(1);
        assertThat(store.queries).isEqualTo(2);
    }

    static final class CountingStore implements Store {
        private final InMemoryStore delegate = new InMemoryStore();
        int queries;

        public Optional<Map<String, Object>> get(String collection, String id) {
            return delegate.get(collection, id);
        }

        public void put(String collection, String id, Map<String, Object> data) {
            delegate.put(collection, id, data);
        }

        public void delete(String collection, String id) {
            delegate.delete(collection, id);
        }

        public List<Map<String, Object>> query(String collection, Map<String, Object> equals,
                                              String rangeField, Object rangeFrom, Object rangeTo,
                                              String orderBy, boolean descending, Integer limit) {
            queries++;
            return delegate.query(collection, equals, rangeField, rangeFrom, rangeTo, orderBy, descending, limit);
        }
    }
}
