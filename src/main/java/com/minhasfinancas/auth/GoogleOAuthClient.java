package com.minhasfinancas.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.config.AppProperties;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

@Service
public class GoogleOAuthClient {

    private static final String AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
    private static final String TOKEN = "https://oauth2.googleapis.com/token";

    private final AppProperties props;
    private final ObjectMapper mapper;
    private final RestClient http = buildHttp();

    private static RestClient buildHttp() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        // Sem timeout, um Google lento prende threads do servidor sob carga.
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(10_000);
        return RestClient.builder().requestFactory(factory).build();
    }

    public GoogleOAuthClient(AppProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
    }

    public record GoogleUser(String sub, String email, String name, String picture) {}

    public boolean configured() {
        return props.google().configured();
    }

    public String authUrl(String state, String redirectUri) {
        return AUTHORIZE
                + "?client_id=" + enc(props.google().clientId())
                + "&redirect_uri=" + enc(redirectUri)
                + "&response_type=code"
                + "&scope=" + enc("openid email profile")
                + "&state=" + enc(state)
                + "&prompt=select_account";
    }

    @SuppressWarnings("unchecked")
    public GoogleUser exchange(String code, String redirectUri) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("code", code);
        form.add("client_id", props.google().clientId());
        form.add("client_secret", props.google().clientSecret());
        form.add("redirect_uri", redirectUri);
        form.add("grant_type", "authorization_code");
        try {
            Map<String, Object> response = http.post()
                    .uri(TOKEN)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(Map.class);
            if (response == null || response.get("id_token") == null) {
                throw new ApiException(502, "google_error", "Google não retornou id_token.");
            }
            return parseIdToken(response.get("id_token").toString());
        } catch (RestClientException e) {
            // Não ecoar resposta do provedor: pode conter detalhes do client.
            throw new ApiException(502, "google_error", "Falha ao validar login Google.");
        }
    }

    private GoogleUser parseIdToken(String idToken) {
        try {
            String[] parts = idToken.split("\\.");
            if (parts.length < 2) throw new ApiException(502, "google_error", "id_token inválido.");
            byte[] payload = Base64.getUrlDecoder().decode(parts[1]);
            Map<String, Object> claims = mapper.readValue(payload, Map.class);

            String iss = String.valueOf(claims.get("iss"));
            if (!"https://accounts.google.com".equals(iss) && !"accounts.google.com".equals(iss)) {
                throw new ApiException(502, "google_error", "Emissor inesperado.");
            }
            if (!props.google().clientId().equals(String.valueOf(claims.get("aud")))) {
                throw new ApiException(502, "google_error", "Audiência inesperada.");
            }
            Number exp = (Number) claims.get("exp");
            if (exp == null || exp.longValue() * 1000L < System.currentTimeMillis()) {
                throw new ApiException(502, "google_error", "id_token expirado.");
            }
            String sub = (String) claims.get("sub");
            if (sub == null || sub.isBlank()) throw new ApiException(502, "google_error", "Conta sem identificador.");
            return new GoogleUser(
                    sub,
                    (String) claims.get("email"),
                    (String) claims.get("name"),
                    (String) claims.get("picture"));
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw new ApiException(502, "google_error", "id_token ilegível.");
        }
    }

    private static String enc(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
