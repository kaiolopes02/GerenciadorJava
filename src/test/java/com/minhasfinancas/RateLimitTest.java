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
        "app.rate-limit.anon-per-hour=2",
        "app.rate-limit.anon-per-day=10",
        "app.rate-limit.write-per-minute=3"
})
class RateLimitTest {

    @Autowired
    MockMvc mvc;

    @Test
    void anonymousCreationIsLimitedPerHour() throws Exception {
        assertThat(anonymous()).isEqualTo(200);
        assertThat(anonymous()).isEqualTo(200);
        assertThat(anonymous()).isEqualTo(429);
    }

    private int anonymous() throws Exception {
        return mvc.perform(post("/api/v1/auth/anonymous").header("Origin", ORIGIN))
                .andReturn().getResponse().getStatus();
    }
}
