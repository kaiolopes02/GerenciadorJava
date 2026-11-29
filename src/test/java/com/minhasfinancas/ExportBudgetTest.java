package com.minhasfinancas;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "app.rate-limit.write-per-minute=1")
class ExportBudgetTest {

    @Autowired
    MockMvc mvc;

    @Test
    void repeatedExportIsBudgeted() throws Exception {
        String session = TestSupport.anonymous(mvc);
        TestSupport.get(mvc, session, "/api/v1/backup/export").getStatus();
        org.assertj.core.api.Assertions.assertThat(
                TestSupport.get(mvc, session, "/api/v1/backup/export").getStatus()).isEqualTo(429);
    }

    @Test
    void repeatedOAuthStartIsBudgeted() throws Exception {
        mvc.perform(get("/api/v1/auth/google")).andReturn();
        org.assertj.core.api.Assertions.assertThat(
                mvc.perform(get("/api/v1/auth/google")).andReturn().getResponse().getStatus()).isEqualTo(429);
    }

    @Test
    void installmentsChargePerDocument() throws Exception {
        String session = TestSupport.anonymous(mvc);
        var response = TestSupport.post(mvc, session, "/api/v1/transactions", java.util.Map.of(
                "date", "2026-11-01", "description", "parcelado", "amountCents", 100,
                "type", "expense", "installments", 2));
        org.assertj.core.api.Assertions.assertThat(response.getStatus()).isEqualTo(429);
    }
}
