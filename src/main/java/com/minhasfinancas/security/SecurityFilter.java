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
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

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
        String path = request.getRequestURI();
        String method = request.getMethod().toUpperCase(Locale.ROOT);

        if (!path.startsWith("/api/")) {
            chain.doFilter(request, response);
            return;
        }

        String ip = clientIp(request);

        try {
            if ("POST".equals(method) && "/api/v1/auth/anonymous".equals(path)) {
                if (!limiter.allow("anon:h:" + ip, props.rateLimit().anonPerHour(), Duration.ofHours(1))
                        || !limiter.allow("anon:d:" + ip, props.rateLimit().anonPerDay(), Duration.ofDays(1))) {
                    throw ApiException.tooManyRequests("Muitas contas criadas. Tente mais tarde.");
                }
            } else if (UNSAFE.contains(method)) {
                if (!limiter.allow("write:" + ip, props.rateLimit().writePerMinute(), Duration.ofMinutes(1))) {
                    throw ApiException.tooManyRequests("Muitas requisições. Aguarde um instante.");
                }
            }

            String token = readCookie(request, props.session().cookieName());
            Optional<SessionService.SessionInfo> info = sessions.resolve(token);
            AuthContext auth = null;
            if (info.isPresent()) {
                Map<String, Object> user = store.get("users", info.get().userId()).orElse(null);
                if (user != null) {
                    String email = Docs.str(user, "email");
                    auth = new AuthContext(info.get().userId(), info.get().kind(), email,
                            Docs.str(user, "name"), Docs.str(user, "picture"), token);
                }
            }
            if (auth != null) request.setAttribute("auth", auth);

            boolean publicRequest = "GET".equals(method) && PUBLIC_GET.contains(path)
                    || "POST".equals(method) && PUBLIC_POST.contains(path);

            if (auth == null && !publicRequest) {
                throw ApiException.unauthorized();
            }

            if (UNSAFE.contains(method) && !"/api/v1/auth/anonymous".equals(path)) {
                checkOrigin(request);
                if (auth == null || !csrf.valid(auth.token(), request.getHeader("X-CSRF-Token"))) {
                    throw new ApiException(403, "csrf", "Token CSRF ausente ou inválido.");
                }
            }

            chain.doFilter(request, response);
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
                return forwarded.split(",")[0].trim();
            }
        }
        return request.getRemoteAddr();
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
