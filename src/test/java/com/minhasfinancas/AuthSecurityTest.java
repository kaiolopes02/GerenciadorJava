package com.minhasfinancas;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static com.minhasfinancas.TestSupport.ORIGIN;
import static com.minhasfinancas.TestSupport.body;
import static com.minhasfinancas.TestSupport.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthSecurityTest {

    @Autowired
    MockMvc mvc;

    @Test
    void anonymousCreatesHardenedCookie() throws Exception {
        MvcResult result = mvc.perform(post("/api/v1/auth/anonymous").header("Origin", ORIGIN)).andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        Cookie cookie = result.getResponse().getCookie("fin-session");
        assertThat(cookie).isNotNull();
        assertThat(cookie.isHttpOnly()).isTrue();
        assertThat(cookie.getPath()).isEqualTo("/");
        String setCookie = result.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).contains("SameSite=Strict");

        JsonNode user = body(result);
        assertThat(user.get("kind").asText()).isEqualTo("anonymous");
        assertThat(user.get("id").asText()).isNotBlank();
    }

    @Test
    void sessionIsRequiredForApi() throws Exception {
        int status = mvc.perform(get("/api/v1/transactions")).andReturn().getResponse().getStatus();
        assertThat(status).isEqualTo(401);
    }

    @Test
    void csrfTokenIsRequiredForWrites() throws Exception {
        String session = TestSupport.anonymous(mvc);
        int status = mvc.perform(post("/api/v1/transactions")
                        .cookie(new Cookie("fin-session", session))
                        .header("Origin", ORIGIN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andReturn().getResponse().getStatus();
        assertThat(status).isEqualTo(403);
    }

    @Test
    void foreignOriginIsRejected() throws Exception {
        String session = TestSupport.anonymous(mvc);
        int status = mvc.perform(post("/api/v1/transactions")
                        .cookie(new Cookie("fin-session", session))
                        .header("Origin", "https://evil.example")
                        .header("X-CSRF-Token", csrf(mvc, session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andReturn().getResponse().getStatus();
        assertThat(status).isEqualTo(403);
    }

    @Test
    void csrfTokenOfAnotherSessionIsRejected() throws Exception {
        String first = TestSupport.anonymous(mvc);
        String second = TestSupport.anonymous(mvc);
        String foreignToken = csrf(mvc, second);
        int status = mvc.perform(post("/api/v1/transactions")
                        .cookie(new Cookie("fin-session", first))
                        .header("Origin", ORIGIN)
                        .header("X-CSRF-Token", foreignToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andReturn().getResponse().getStatus();
        assertThat(status).isEqualTo(403);
    }

    @Test
    void logoutInvalidatesSession() throws Exception {
        String session = TestSupport.anonymous(mvc);
        assertThat(TestSupport.get(mvc, session, "/api/v1/auth/me").getStatus()).isEqualTo(200);
        TestSupport.post(mvc, session, "/api/v1/auth/logout", null);
        assertThat(TestSupport.get(mvc, session, "/api/v1/auth/me").getStatus()).isEqualTo(401);
    }

    @Test
    void idorIsBlockedBetweenUsers() throws Exception {
        String owner = TestSupport.anonymous(mvc);
        String attacker = TestSupport.anonymous(mvc);
        String created = TestSupport.post(mvc, owner, "/api/v1/transactions", java.util.Map.of(
                "date", "2026-11-10", "description", "Mercado", "amountCents", 12345, "type", "expense"))
                .getContentAsString();
        String id = com.minhasfinancas.TestSupport.JSON.readTree(created).get("items").get(0).get("id").asText();

        int updateStatus = TestSupport.put(mvc, attacker, "/api/v1/transactions/" + id, java.util.Map.of(
                "date", "2026-11-10", "description", "Roubado", "amountCents", 1, "type", "expense"))
                .getStatus();
        assertThat(updateStatus).isEqualTo(404);
        assertThat(TestSupport.delete(mvc, attacker, "/api/v1/transactions/" + id).getStatus()).isEqualTo(404);
        assertThat(TestSupport.get(mvc, attacker, "/api/v1/transactions?month=2026-11").getContentAsString())
                .doesNotContain("Mercado");
    }

    @Test
    void securityHeadersArePresent() throws Exception {
        var response = mvc.perform(get("/api/v1/health")).andReturn().getResponse();
        assertThat(response.getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(response.getHeader("X-Frame-Options")).isEqualTo("DENY");
        assertThat(response.getHeader("Content-Security-Policy")).contains("frame-ancestors 'none'");
        assertThat(response.getHeader("Referrer-Policy")).isEqualTo("strict-origin-when-cross-origin");
    }

    @Test
    void csrfTokenStableForSession() throws Exception {
        String session = TestSupport.anonymous(mvc);
        assertThat(csrf(mvc, session)).isEqualTo(csrf(mvc, session));
    }
}
