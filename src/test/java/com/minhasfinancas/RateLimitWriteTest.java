package com.minhasfinancas;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static com.minhasfinancas.TestSupport.ORIGIN;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "app.rate-limit.anon-per-hour=1000",
        "app.rate-limit.anon-per-day=1000",
        "app.rate-limit.write-per-minute=3"
})
class RateLimitWriteTest {

    @Autowired
    MockMvc mvc;

    @Test
    void writesAreLimitedPerMinute() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String csrf = TestSupport.csrf(mvc, session);
        int limited = 0;
        for (int i = 0; i < 10; i++) {
            int status = mvc.perform(post("/api/v1/transactions")
                            .cookie(new jakarta.servlet.http.Cookie("fin-session", session))
                            .header("Origin", ORIGIN)
                            .header("X-CSRF-Token", csrf)
                            .contentType("application/json")
                            .content("{\"date\":\"2026-11-01\",\"description\":\"x\",\"amountCents\":1,\"type\":\"expense\"}"))
                    .andReturn().getResponse().getStatus();
            if (status == 429) limited++;
        }
        assertThat(limited).isGreaterThan(0);
    }
}
