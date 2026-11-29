package com.minhasfinancas;

import com.fasterxml.jackson.databind.JsonNode;
import com.minhasfinancas.auth.GoogleOAuthClient;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static com.minhasfinancas.TestSupport.JSON;
import static com.minhasfinancas.TestSupport.ORIGIN;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GoogleLinkMergeTest {

    @Autowired
    MockMvc mvc;

    @MockBean
    GoogleOAuthClient google;

    @BeforeEach
    void mockGoogle() {
        String unique = java.util.UUID.randomUUID().toString();
        when(google.configured()).thenReturn(true);
        when(google.authUrl(any(), any())).thenAnswer(invocation ->
                "https://accounts.google.com/o/oauth2/v2/auth?state=" + invocation.getArgument(0));
        when(google.exchange(any(), any())).thenReturn(
                new GoogleOAuthClient.GoogleUser("sub-" + unique, unique + "@exemplo.com", "Pessoa", null));
    }

    private String startFlow(String session) throws Exception {
        MvcResult start = mvc.perform(get("/api/v1/auth/google?mode=login")
                .cookie(new Cookie("fin-session", session))).andReturn();
        assertThat(start.getResponse().getStatus()).isEqualTo(302);
        String location = start.getResponse().getHeader("Location");
        String state = location.replaceAll(".*[?&]state=([^&]+).*", "$1");
        String stateCookie = start.getResponse().getCookie("oauth_state").getValue();
        assertThat(state).isEqualTo(stateCookie);

        MvcResult callback = mvc.perform(get("/api/v1/auth/google/callback?code=abc&state=" + state)
                .cookie(new Cookie("oauth_state", stateCookie))).andReturn();
        return callback.getResponse().getRedirectedUrl() + "|" + callback.getResponse().getHeader("Location");
    }

    @Test
    void firstGoogleLoginMigratesAnonymousData() throws Exception {
        String anonymous = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, anonymous, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Minha despesa", "amountCents", 4321, "type", "expense"));

        MvcResult start = mvc.perform(get("/api/v1/auth/google?mode=login")
                .cookie(new Cookie("fin-session", anonymous))).andReturn();
        String location = start.getResponse().getHeader("Location");
        String state = location.replaceAll(".*[?&]state=([^&]+).*", "$1");

        MvcResult callback = mvc.perform(get("/api/v1/auth/google/callback?code=abc&state=" + state)
                .cookie(new Cookie("oauth_state", start.getResponse().getCookie("oauth_state").getValue()))).andReturn();
        assertThat(callback.getResponse().getStatus()).isEqualTo(302);
        assertThat(callback.getResponse().getHeader("Location")).isEqualTo("/?google=conectado");
        Cookie sessionCookie = callback.getResponse().getCookie("fin-session");
        assertThat(sessionCookie).isNotNull();

        String googleSession = sessionCookie.getValue();
        JsonNode me = JSON.readTree(TestSupport.get(mvc, googleSession, "/api/v1/auth/me").getContentAsString());
        assertThat(me.get("kind").asText()).isEqualTo("google");
        assertThat(me.get("email").asText()).endsWith("@exemplo.com");
        assertThat(TestSupport.get(mvc, googleSession, "/api/v1/transactions?month=2026-11").getContentAsString())
                .contains("Minha despesa");
    }

    @Test
    void existingGoogleAccountRequiresMergeConfirmation() throws Exception {
        String first = TestSupport.anonymous(mvc);
        startFlow(first);

        String second = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, second, "/api/v1/transactions", Map.of(
                "date", "2026-11-06", "description", "Dado anônimo", "amountCents", 111, "type", "expense"));

        MvcResult start = mvc.perform(get("/api/v1/auth/google?mode=login")
                .cookie(new Cookie("fin-session", second))).andReturn();
        String state = start.getResponse().getHeader("Location").replaceAll(".*[?&]state=([^&]+).*", "$1");
        MvcResult callback = mvc.perform(get("/api/v1/auth/google/callback?code=abc&state=" + state)
                .cookie(new Cookie("oauth_state", start.getResponse().getCookie("oauth_state").getValue()))).andReturn();
        assertThat(callback.getResponse().getHeader("Location")).isEqualTo("/?google=mesclar");
        assertThat(callback.getResponse().getCookie("fin-session")).isNull();

        JsonNode me = JSON.readTree(TestSupport.get(mvc, second, "/api/v1/auth/me").getContentAsString());
        assertThat(me.get("pendingMerge").asBoolean()).isTrue();

        assertThat(TestSupport.post(mvc, second, "/api/v1/auth/link/merge",
                Map.of("confirm", "ERRADO")).getStatus()).isEqualTo(400);

        var merged = TestSupport.post(mvc, second, "/api/v1/auth/link/merge", Map.of("confirm", "MESCLAR"));
        assertThat(merged.getStatus()).isEqualTo(200);
        String newSession = merged.getCookie("fin-session").getValue();

        JsonNode mergedMe = JSON.readTree(TestSupport.get(mvc, newSession, "/api/v1/auth/me").getContentAsString());
        assertThat(mergedMe.get("kind").asText()).isEqualTo("google");
        assertThat(mergedMe.get("pendingMerge").asBoolean()).isFalse();
        assertThat(TestSupport.get(mvc, newSession, "/api/v1/transactions?month=2026-11").getContentAsString())
                .contains("Dado an");
    }

    @Test
    void goalsAloneRequireMergeConfirmation() throws Exception {
        String first = TestSupport.anonymous(mvc);
        startFlow(first);

        String second = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, second, "/api/v1/goals", Map.of("name", "Reserva", "targetCents", 1000));

        MvcResult start = mvc.perform(get("/api/v1/auth/google?mode=login")
                .cookie(new Cookie("fin-session", second))).andReturn();
        String state = start.getResponse().getHeader("Location").replaceAll(".*[?&]state=([^&]+).*", "$1");
        MvcResult callback = mvc.perform(get("/api/v1/auth/google/callback?code=abc&state=" + state)
                .cookie(new Cookie("oauth_state", start.getResponse().getCookie("oauth_state").getValue()))).andReturn();
        assertThat(callback.getResponse().getHeader("Location")).isEqualTo("/?google=mesclar");

        String newSession = TestSupport.post(mvc, second, "/api/v1/auth/link/merge",
                Map.of("confirm", "MESCLAR")).getCookie("fin-session").getValue();
        assertThat(TestSupport.get(mvc, newSession, "/api/v1/goals").getContentAsString()).contains("Reserva");
    }

    @Test
    void emptyAnonymousSessionLinksWithoutMergePrompt() throws Exception {
        String first = TestSupport.anonymous(mvc);
        startFlow(first);

        String second = TestSupport.anonymous(mvc);
        MvcResult start = mvc.perform(get("/api/v1/auth/google?mode=login")
                .cookie(new Cookie("fin-session", second))).andReturn();
        String state = start.getResponse().getHeader("Location").replaceAll(".*[?&]state=([^&]+).*", "$1");
        MvcResult callback = mvc.perform(get("/api/v1/auth/google/callback?code=abc&state=" + state)
                .cookie(new Cookie("oauth_state", start.getResponse().getCookie("oauth_state").getValue()))).andReturn();
        assertThat(callback.getResponse().getHeader("Location")).isEqualTo("/?google=conectado");
    }

    @Test
    void callbackWithoutStateCookieIsRejected() throws Exception {
        String session = TestSupport.anonymous(mvc);
        MvcResult start = mvc.perform(get("/api/v1/auth/google?mode=login")
                .cookie(new Cookie("fin-session", session))).andReturn();
        String state = start.getResponse().getHeader("Location").replaceAll(".*[?&]state=([^&]+).*", "$1");

        int status = mvc.perform(get("/api/v1/auth/google/callback?code=abc&state=" + state))
                .andReturn().getResponse().getStatus();
        assertThat(status).isEqualTo(403);
    }
}
