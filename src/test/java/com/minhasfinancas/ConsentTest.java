package com.minhasfinancas;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static com.minhasfinancas.TestSupport.JSON;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ConsentTest {

    @Autowired
    MockMvc mvc;

    @Test
    void newSessionStartsWithoutConsentAndFinancialDataIsBlocked() throws Exception {
        String session = TestSupport.anonymousRaw(mvc);

        JsonNode me = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/auth/me").getContentAsString());
        assertThat(me.get("termsVersion").asText()).isNotBlank();
        assertThat(me.get("privacyVersion").asText()).isNotBlank();
        assertThat(me.has("consentAt")).isFalse();

        var blocked = TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-12-04", "description", "Antes do aceite", "amountCents", 100, "type", "expense"));
        assertThat(blocked.getStatus()).isEqualTo(403);
        assertThat(blocked.getContentAsString()).contains("consent_required");
    }

    @Test
    void acceptingRecordsVersionsAndUnlocksTheApi() throws Exception {
        String session = TestSupport.anonymousRaw(mvc);
        TestSupport.acceptConsent(mvc, session);

        JsonNode me = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/auth/me").getContentAsString());
        assertThat(me.get("acceptedTermsVersion").asText()).isEqualTo(me.get("termsVersion").asText());
        assertThat(me.get("acceptedPrivacyVersion").asText()).isEqualTo(me.get("privacyVersion").asText());
        assertThat(me.get("consentAt").asText()).isNotBlank();

        var created = TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-12-04", "description", "Depois do aceite", "amountCents", 100, "type", "expense"));
        assertThat(created.getStatus()).isEqualTo(201);
    }

    @Test
    void outdatedVersionIsRejected() throws Exception {
        String session = TestSupport.anonymousRaw(mvc);
        var rejected = TestSupport.post(mvc, session, "/api/v1/auth/consent", Map.of(
                "termsVersion", "1999-01-01", "privacyVersion", "1999-01-01"));
        assertThat(rejected.getStatus()).isEqualTo(400);
        assertThat(rejected.getContentAsString()).contains("desatualizada");
    }

    @Test
    void exportIncludesTheAccountProfile() throws Exception {
        String session = TestSupport.anonymous(mvc);
        JsonNode backup = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/backup/export").getContentAsString());
        JsonNode profile = backup.get("profile");
        assertThat(profile).isNotNull();
        assertThat(profile.get("kind").asText()).isEqualTo("anonymous");
        assertThat(profile.get("consentAt").asText()).isNotBlank();
        assertThat(profile.get("termsVersion").asText()).isNotBlank();
    }
}
