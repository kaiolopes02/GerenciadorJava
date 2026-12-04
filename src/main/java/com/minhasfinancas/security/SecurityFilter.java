package com.minhasfinancas.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.auth.AuthContext;
import com.minhasfinancas.auth.CsrfService;
import com.minhasfinancas.auth.RateLimiter;
import com.minhasfinancas.auth.SessionService;
import com.minhasfinancas.config.AppProperties;
import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;

import java.io.IOException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Component
@Order(1)
public class SecurityFilter extends OncePerRequestFilter {

    private static final Set<String> PUBLIC_GET = Set.of(
            "/api/v1/health",
            "/api/v1/auth/google",
            "/api/v1/auth/google/callback");
    private static final Set<String> PUBLIC_POST = Set.of("/api/v1/auth/anonymous");
    private static final Set<String> UNSAFE = Set.of("POST", "PUT", "PATCH", "DELETE");
    private static final long MAX_JSON_BODY = 8L * 1024 * 1024;
    // Mesma decodificação e limpeza que o Spring usa no roteamento: sem isso,
    // /%61pi/v1/... chega ao controller sem passar pelo gate de autenticação.
    private static final UrlPathHelper PATH_HELPER = new UrlPathHelper();

    public static class PayloadTooLargeException extends IOException {
        public PayloadTooLargeException() {
            super("corpo acima do limite");
        }
    }

    private final SessionService sessions;
    private final CsrfService csrf;
    private final RateLimiter limiter;
    private final Store store;
    private final AppProperties props;
    private final ObjectMapper mapper;

    public SecurityFilter(SessionService sessions, CsrfService csrf, RateLimiter limiter,
                          Store store, AppProperties props, ObjectMapper mapper) {
        this.sessions = sessions;
        this.csrf = csrf;
        this.limiter = limiter;
        this.store = store;
        this.props = props;
        this.mapper = mapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        addSecurityHeaders(response, request);
        // O gate precisa enxergar exatamente o caminho que o roteamento enxerga:
        // decodificado, sem matriz e sem segmentos vazios.
        String path = PATH_HELPER.getPathWithinApplication(request);
        String method = request.getMethod().toUpperCase(Locale.ROOT);

        if (!path.startsWith("/api/")) {
            chain.doFilter(request, response);
            return;
        }

        String ip = clientIp(request);

        boolean jsonBody = UNSAFE.contains(method) && request.getContentType() != null
                && request.getContentType().startsWith("application/json");

        try {
            if (jsonBody && request.getContentLengthLong() > MAX_JSON_BODY) {
                throw new ApiException(413, "payload_too_large", "Corpo da requisição acima do limite.");
            }
            if ("POST".equals(method) && "/api/v1/auth/anonymous".equals(path)) {
                if (!limiter.allow("anon:h:" + ip, props.rateLimit().anonPerHour(), Duration.ofHours(1))
                        || !limiter.allow("anon:d:" + ip, props.rateLimit().anonPerDay(), Duration.ofDays(1))) {
                    throw ApiException.tooManyRequests("Muitas contas criadas. Tente mais tarde.");
                }
            } else if ("GET".equals(method)
                    && ("/api/v1/auth/google".equals(path) || "/api/v1/auth/google/callback".equals(path))) {
                if (!limiter.allow("oauth:" + ip, props.rateLimit().writePerMinute(), Duration.ofMinutes(1))) {
                    throw ApiException.tooManyRequests("Muitos logins. Aguarde um instante.");
                }
            } else if (UNSAFE.contains(method) && !"/api/v1/auth/consent".equals(path)) {
                if (!limiter.allow("write:" + ip, props.rateLimit().writePerMinute(), Duration.ofMinutes(1))) {
                    throw ApiException.tooManyRequests("Muitas requisições. Aguarde um instante.");
                }
            }

            String token = readCookie(request, props.session().cookieName());
            Optional<SessionService.SessionInfo> info = sessions.resolve(token);
            AuthContext auth = null;
            Map<String, Object> user = null;
            if (info.isPresent()) {
                user = store.get("users", info.get().userId()).orElse(null);
                if (user != null) {
                    String email = Docs.str(user, "email");
                    auth = new AuthContext(info.get().userId(), info.get().kind(), email,
                            Docs.str(user, "name"), Docs.str(user, "picture"), token);
                }
            }
            if (auth != null) request.setAttribute("auth", auth);

            boolean consentExempt = path.startsWith("/api/v1/auth/") || path.startsWith("/api/v1/account");
            if (auth != null && !consentExempt && !hasCurrentConsent(user)) {
                throw new ApiException(403, "consent_required", "Aceite os termos e a política para continuar.");
            }

            boolean publicRequest = "GET".equals(method) && PUBLIC_GET.contains(path)
                    || "POST".equals(method) && PUBLIC_POST.contains(path);

            if (auth == null && !publicRequest) {
                throw ApiException.unauthorized();
            }

            if (auth != null && "GET".equals(method) && path.startsWith("/api/v1/backup/export")) {
                if (!limiter.allow("export:" + auth.userId(), props.rateLimit().writePerMinute(),
                        Duration.ofMinutes(1))) {
                    throw ApiException.tooManyRequests("Muitas exportações. Aguarde um instante.");
                }
            }

            if (UNSAFE.contains(method)) {
                checkOrigin(request);
                if (!"/api/v1/auth/anonymous".equals(path)
                        && (auth == null || !csrf.valid(auth.token(), request.getHeader("X-CSRF-Token")))) {
                    throw new ApiException(403, "csrf", "Token CSRF ausente ou inválido.");
                }
            }

            chain.doFilter(jsonBody ? limitedJsonBody(request) : request, response);
        } catch (ApiException ex) {
            response.setStatus(ex.status());
            response.setContentType("application/json; charset=utf-8");
            if (ex.status() == 429) response.setHeader("Retry-After", "60");
            Map<String, Object> error = new LinkedHashMap<>();
            error.put("code", ex.code());
            error.put("message", ex.getMessage());
            mapper.writeValue(response.getOutputStream(), Map.of("error", error));
        }
    }

    private boolean hasCurrentConsent(Map<String, Object> user) {
        if (user == null || props.legal() == null) return false;
        return props.legal().termsVersion().equals(Docs.str(user, "termsVersion"))
                && props.legal().privacyVersion().equals(Docs.str(user, "privacyVersion"))
                && Docs.str(user, "consentAt") != null;
    }

    // Content-Length is absent on chunked requests, so count the stream too.
    private HttpServletRequest limitedJsonBody(HttpServletRequest request) {
        return new HttpServletRequestWrapper(request) {
            @Override
            public ServletInputStream getInputStream() throws IOException {
                ServletInputStream in = super.getInputStream();
                return new ServletInputStream() {
                    private long read;

                    private void count(int n) throws IOException {
                        if (n > 0) {
                            read += n;
                            if (read > MAX_JSON_BODY) throw new PayloadTooLargeException();
                        }
                    }

                    @Override
                    public int read() throws IOException {
                        int b = in.read();
                        count(b >= 0 ? 1 : 0);
                        return b;
                    }

                    @Override
                    public int read(byte[] buffer, int offset, int length) throws IOException {
                        int n = in.read(buffer, offset, length);
                        count(n);
                        return n;
                    }

                    @Override
                    public boolean isFinished() {
                        return in.isFinished();
                    }

                    @Override
                    public boolean isReady() {
                        return in.isReady();
                    }

                    @Override
                    public void setReadListener(ReadListener listener) {
                        in.setReadListener(listener);
                    }
                };
            }
        };
    }

    private void checkOrigin(HttpServletRequest request) {
        String origin = request.getHeader("Origin");
        if (origin != null) {
            if (!props.allowedOrigins().contains(origin)) {
                throw ApiException.forbidden("Origem não permitida.");
            }
            return;
        }
        String referer = request.getHeader("Referer");
        if (referer != null) {
            for (String allowed : props.allowedOrigins()) {
                if (referer.startsWith(allowed + "/") || referer.equals(allowed)) return;
            }
        }
        throw ApiException.forbidden("Origem ausente.");
    }

    private void addSecurityHeaders(HttpServletResponse response, HttpServletRequest request) {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        response.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
        response.setHeader("Content-Security-Policy",
                "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; "
                        + "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; "
                        + "form-action 'self'; manifest-src 'self'; worker-src 'self'");
        if (request.isSecure() || props.session().secure()) {
            response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
        }
    }

    private String clientIp(HttpServletRequest request) {
        if (props.trustProxy()) {
            String forwarded = request.getHeader("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                // O proxy confiável acrescenta o IP real ao final. Usar o primeiro
                // valor deixaria o cliente forjar o header e furar o rate limit.
                return lastForwardedIp(forwarded, request.getRemoteAddr());
            }
        }
        return request.getRemoteAddr();
    }

    public static String lastForwardedIp(String forwarded, String fallback) {
        String[] parts = forwarded.split(",");
        for (int i = parts.length - 1; i >= 0; i--) {
            String candidate = parts[i].trim();
            if (!candidate.isEmpty()) return candidate;
        }
        return fallback;
    }

    static String readCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie cookie : cookies) {
            if (cookie.getName().equals(name)) return cookie.getValue();
        }
        return null;
    }
}
