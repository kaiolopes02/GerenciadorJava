package com.minhasfinancas;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;

public final class TestSupport {

    public static final String ORIGIN = "http://localhost:8080";
    public static final ObjectMapper JSON = new ObjectMapper();

    private TestSupport() {}

    public static JsonNode body(MvcResult result) throws Exception {
        return JSON.readTree(result.getResponse().getContentAsString());
    }

    public static String anonymous(MockMvc mvc) throws Exception {
        String session = anonymousRaw(mvc);
        acceptConsent(mvc, session);
        return session;
    }

    public static String anonymousRaw(MockMvc mvc) throws Exception {
        MvcResult result = mvc.perform(MockMvcRequestBuilders.post("/api/v1/auth/anonymous").header("Origin", ORIGIN))
                .andReturn();
        Cookie cookie = result.getResponse().getCookie("fin-session");
        if (cookie == null) throw new IllegalStateException("sem cookie de sessão: " + result.getResponse().getContentAsString());
        return cookie.getValue();
    }

    public static void acceptConsent(MockMvc mvc, String session) throws Exception {
        JsonNode me = JSON.readTree(get(mvc, session, "/api/v1/auth/me").getContentAsString());
        var response = post(mvc, session, "/api/v1/auth/consent", java.util.Map.of(
                "termsVersion", me.get("termsVersion").asText(),
                "privacyVersion", me.get("privacyVersion").asText()));
        if (response.getStatus() != 200) {
            throw new IllegalStateException("aceite falhou: " + response.getContentAsString());
        }
    }

    public static String csrf(MockMvc mvc, String session) throws Exception {
        MvcResult result = mvc.perform(MockMvcRequestBuilders.get("/api/v1/auth/csrf").cookie(new Cookie("fin-session", session)))
                .andReturn();
        return body(result).get("token").asText();
    }

    public static MockHttpServletResponse post(MockMvc mvc, String session, String path, Object payload) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post(path)
                        .cookie(new Cookie("fin-session", session))
                        .header("Origin", ORIGIN)
                        .header("X-CSRF-Token", csrf(mvc, session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload == null ? "{}" : JSON.writeValueAsString(payload)))
                .andReturn().getResponse();
    }

    public static MockHttpServletResponse put(MockMvc mvc, String session, String path, Object payload) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.put(path)
                        .cookie(new Cookie("fin-session", session))
                        .header("Origin", ORIGIN)
                        .header("X-CSRF-Token", csrf(mvc, session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(payload)))
                .andReturn().getResponse();
    }

    public static MockHttpServletResponse delete(MockMvc mvc, String session, String path) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.delete(path)
                        .cookie(new Cookie("fin-session", session))
                        .header("Origin", ORIGIN)
                        .header("X-CSRF-Token", csrf(mvc, session)))
                .andReturn().getResponse();
    }

    public static MockHttpServletResponse get(MockMvc mvc, String session, String path) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.get(path).cookie(new Cookie("fin-session", session)))
                .andReturn().getResponse();
    }

    public static String firstCategoryId(MockMvc mvc, String session) throws Exception {
        JsonNode items = JSON.readTree(get(mvc, session, "/api/v1/categories").getContentAsString()).get("items");
        return items.get(0).get("id").asText();
    }
}
