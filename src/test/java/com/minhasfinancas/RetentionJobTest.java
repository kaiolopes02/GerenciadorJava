package com.minhasfinancas;

import com.minhasfinancas.jobs.RetentionJob;
import com.minhasfinancas.store.Store;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RetentionJobTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    RetentionJob job;

    @Autowired
    Store store;

    @Test
    void oldAnonymousAccountsAreDeletedWithTheirData() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String userId = TestSupport.JSON
                .readTree(TestSupport.get(mvc, session, "/api/v1/auth/me").getContentAsString())
                .get("id").asText();
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-01-01", "description", "Antiga", "amountCents", 100, "type", "expense"));

        Map<String, Object> user = new java.util.HashMap<>(store.get("users", userId).orElseThrow());
        user.put("lastSeenAt", Instant.now().minus(120, ChronoUnit.DAYS).toString());
        store.put("users", userId, user);

        job.purge();

        assertThat(store.get("users", userId)).isEmpty();
        assertThat(TestSupport.get(mvc, session, "/api/v1/auth/me").getStatus()).isEqualTo(401);
        assertThat(store.query("transactions", Map.of("ownerId", userId),
                null, null, null, null, false, null)).isEmpty();
    }

    @Test
    void activeAnonymousAccountsSurvive() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String userId = TestSupport.JSON
                .readTree(TestSupport.get(mvc, session, "/api/v1/auth/me").getContentAsString())
                .get("id").asText();
        job.purge();
        assertThat(store.get("users", userId)).isPresent();
    }

    @Test
    void openingTheAppRefreshesLastSeen() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String userId = TestSupport.JSON
                .readTree(TestSupport.get(mvc, session, "/api/v1/auth/me").getContentAsString())
                .get("id").asText();
        Map<String, Object> user = new java.util.HashMap<>(store.get("users", userId).orElseThrow());
        user.put("lastSeenAt", Instant.now().minus(120, ChronoUnit.DAYS).toString());
        store.put("users", userId, user);

        TestSupport.get(mvc, session, "/api/v1/auth/me");
        job.purge();

        assertThat(store.get("users", userId)).isPresent();
    }
}
