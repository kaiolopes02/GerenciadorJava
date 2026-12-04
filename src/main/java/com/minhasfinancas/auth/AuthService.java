package com.minhasfinancas.auth;

import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.categories.CategoryService;
import com.minhasfinancas.config.AppProperties;
import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class AuthService {

    public static final List<String> OWNED_COLLECTIONS = List.of(
            "transactions", "transactions_trash", "categories", "goals", "goalDeposits", "debts", "debtPayments");

    private static final Duration STATE_TTL = Duration.ofMinutes(10);
    private static final Duration TICKET_TTL = Duration.ofMinutes(5);

    private final Store store;
    private final SessionService sessions;
    private final GoogleOAuthClient google;
    private final CategoryService categories;
    private final AppProperties props;
    private final SecureRandom random = new SecureRandom();

    public AuthService(Store store, SessionService sessions, GoogleOAuthClient google,
                       CategoryService categories, AppProperties props) {
        this.store = store;
        this.sessions = sessions;
        this.google = google;
        this.categories = categories;
        this.props = props;
    }

    public Map<String, Object> createAnonymous() {
        String id = newUser("anonymous", null, null, null, null);
        categories.seed(id);
        return view(id, false, null);
    }

    private String newUser(String kind, String googleSub, String email, String name, String picture) {
        String id = java.util.UUID.randomUUID().toString();
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("kind", kind);
        doc.put("createdAt", Instant.now().toString());
        doc.put("lastSeenAt", Instant.now().toString());
        Docs.put(doc, "googleSub", googleSub);
        Docs.put(doc, "email", email);
        Docs.put(doc, "name", name);
        Docs.put(doc, "picture", picture);
        store.put("users", id, doc);
        return id;
    }

    public Map<String, Object> view(String userId, boolean pendingMerge, String redirect) {
        Map<String, Object> user = store.get("users", userId)
                .orElseThrow(() -> ApiException.unauthorized());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", userId);
        out.put("kind", Docs.str(user, "kind", "anonymous"));
        out.put("email", Docs.str(user, "email"));
        out.put("name", Docs.str(user, "name"));
        out.put("picture", Docs.str(user, "picture"));
        out.put("pendingMerge", pendingMerge);
        out.put("lgpdContact", props.lgpdContact());
        out.put("termsVersion", legal().termsVersion());
        out.put("privacyVersion", legal().privacyVersion());
        Docs.put(out, "acceptedTermsVersion", Docs.str(user, "termsVersion"));
        Docs.put(out, "acceptedPrivacyVersion", Docs.str(user, "privacyVersion"));
        Docs.put(out, "consentAt", Docs.str(user, "consentAt"));
        Docs.put(out, "googleRedirect", redirect);
        return out;
    }

    private AppProperties.Legal legal() {
        if (props.legal() == null) throw new IllegalStateException("app.legal não configurado");
        return props.legal();
    }

    public Map<String, Object> recordConsent(AuthContext auth, String termsVersion, String privacyVersion) {
        AppProperties.Legal legal = legal();
        if (!legal.termsVersion().equals(termsVersion) || !legal.privacyVersion().equals(privacyVersion)) {
            throw ApiException.badRequest("Versão dos termos desatualizada. Recarregue a página e leia novamente.");
        }
        Map<String, Object> user = store.get("users", auth.userId())
                .orElseThrow(ApiException::unauthorized);
        user.put("termsVersion", termsVersion);
        user.put("privacyVersion", privacyVersion);
        user.put("consentAt", Instant.now().toString());
        store.put("users", auth.userId(), user);
        boolean pending = store.get("linkTickets", auth.userId()).isPresent();
        return view(auth.userId(), pending, null);
    }

    public Map<String, Object> me(AuthContext auth) {
        Map<String, Object> user = store.get("users", auth.userId())
                .orElseThrow(() -> ApiException.unauthorized());
        user.remove("id");
        user.put("lastSeenAt", Instant.now().toString());
        store.put("users", auth.userId(), user);
        boolean pending = store.get("linkTickets", auth.userId()).isPresent();
        return view(auth.userId(), pending, null);
    }

    public String startGoogle(AuthContext auth, String mode) {
        if (!google.configured()) {
            throw new ApiException(503, "google_unavailable", "Login Google não configurado neste ambiente.");
        }
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("mode", "link".equals(mode) ? "link" : "login");
        Docs.put(doc, "sourceUserId", auth == null ? null : auth.userId());
        doc.put("createdAt", Instant.now().toString());
        doc.put("expiresAt", Instant.now().plus(STATE_TTL).toString());
        store.put("oauthStates", state, doc);

        return google.authUrl(state, redirectUri());
    }

    public record LoginResult(String redirectTo, String sessionToken, String kind) {}

    public LoginResult finishGoogle(String code, String state, String stateCookie) {
        if (state == null || stateCookie == null || !state.equals(stateCookie)) {
            throw ApiException.forbidden("Estado de login inválido.");
        }
        Map<String, Object> stateDoc = store.get("oauthStates", state)
                .orElseThrow(() -> ApiException.forbidden("Estado de login expirado."));
        store.delete("oauthStates", state);
        if (Instant.parse(Docs.str(stateDoc, "expiresAt")).isBefore(Instant.now())) {
            throw ApiException.forbidden("Estado de login expirado.");
        }
        GoogleOAuthClient.GoogleUser profile = google.exchange(code, redirectUri());
        String sourceUserId = Docs.str(stateDoc, "sourceUserId");
        Optional<Map<String, Object>> existing = findGoogleUser(profile.sub());

        if (existing.isPresent()) {
            String targetId = Docs.str(existing.get(), "id");
            if (targetId.equals(sourceUserId)) {
                return switchSession(targetId, "google", "/?google=ja-conectado");
            }
            boolean sourceHasData = sourceUserId != null && hasData(sourceUserId);
            if (sourceHasData) {
                Map<String, Object> ticket = new LinkedHashMap<>();
                ticket.put("targetUserId", targetId);
                ticket.put("createdAt", Instant.now().toString());
                ticket.put("expiresAt", Instant.now().plus(TICKET_TTL).toString());
                store.put("linkTickets", sourceUserId, ticket);
                return new LoginResult("/?google=mesclar", null, "anonymous");
            }
            if (sourceUserId != null) deleteUser(sourceUserId);
            return switchSession(targetId, "google", "/?google=conectado");
        }

        String newId = newUser("google", profile.sub(), profile.email(), profile.name(), profile.picture());
        categories.seed(newId);
        if (sourceUserId != null) {
            moveData(sourceUserId, newId);
            copyConsent(sourceUserId, newId);
            deleteUser(sourceUserId);
        }
        return switchSession(newId, "google", "/?google=conectado");
    }

    private LoginResult switchSession(String userId, String kind, String redirect) {
        String token = sessions.create(userId, kind);
        return new LoginResult(redirect, token, kind);
    }

    public LoginResult merge(AuthContext auth, String confirm) {
        if (!"MESCLAR".equals(confirm)) {
            throw ApiException.badRequest("Digite MESCLAR para confirmar a mesclagem.");
        }
        Map<String, Object> ticket = store.get("linkTickets", auth.userId())
                .orElseThrow(() -> ApiException.notFound("Nenhuma mesclagem pendente."));
        if (Instant.parse(Docs.str(ticket, "expiresAt")).isBefore(Instant.now())) {
            store.delete("linkTickets", auth.userId());
            throw ApiException.conflict("ticket_expired", "Pedido de mesclagem expirado.");
        }
        String targetId = Docs.str(ticket, "targetUserId");
        moveData(auth.userId(), targetId);
        copyConsent(auth.userId(), targetId);
        deleteUser(auth.userId());
        store.delete("linkTickets", auth.userId());
        String token = sessions.create(targetId, "google");
        return new LoginResult("/?google=mesclado", token, "google");
    }

    /** Preserva o aceite já dado na sessão anônima ao migrar ou mesclar para o Google. */
    private void copyConsent(String from, String to) {
        if (from == null || from.equals(to)) return;
        Map<String, Object> source = store.get("users", from).orElse(null);
        Map<String, Object> target = store.get("users", to).orElse(null);
        if (source == null || target == null || Docs.str(target, "consentAt") != null) return;
        String terms = Docs.str(source, "termsVersion");
        String privacy = Docs.str(source, "privacyVersion");
        String at = Docs.str(source, "consentAt");
        if (terms == null || privacy == null || at == null) return;
        target.put("termsVersion", terms);
        target.put("privacyVersion", privacy);
        target.put("consentAt", at);
        store.put("users", to, target);
    }

    private void moveData(String from, String to) {
        for (String collection : OWNED_COLLECTIONS) {
            for (Map<String, Object> doc : store.query(collection, Map.of("ownerId", from),
                    null, null, null, null, false, null)) {
                Map<String, Object> data = new LinkedHashMap<>(doc);
                data.remove("id");
                data.put("ownerId", to);
                store.put(collection, Docs.str(doc, "id"), data);
            }
        }
    }

    public void deleteData(String userId) {
        for (String collection : OWNED_COLLECTIONS) {
            for (Map<String, Object> doc : store.query(collection, Map.of("ownerId", userId),
                    null, null, null, null, false, null)) {
                store.delete(collection, Docs.str(doc, "id"));
            }
        }
        store.delete("linkTickets", userId);
    }

    public void deleteUser(String userId) {
        deleteData(userId);
        for (Map<String, Object> state : store.query("oauthStates", Map.of("sourceUserId", userId),
                null, null, null, null, false, null)) {
            store.delete("oauthStates", Docs.str(state, "id"));
        }
        sessions.revokeAllForUser(userId);
        store.delete("users", userId);
    }

    public boolean hasData(String userId) {
        for (String collection : OWNED_COLLECTIONS) {
            // Categorias são semeadas em toda conta anônima; não contam como dados do usuário.
            if ("categories".equals(collection)) continue;
            if (!store.query(collection, Map.of("ownerId", userId),
                    null, null, null, null, false, 1).isEmpty()) return true;
        }
        return false;
    }

    private Optional<Map<String, Object>> findGoogleUser(String sub) {
        return store.query("users", Map.of("googleSub", sub), null, null, null, null, false, 1)
                .stream().findFirst();
    }

    public String redirectUri() {
        return props.publicBaseUrl() + "/api/v1/auth/google/callback";
    }
}
