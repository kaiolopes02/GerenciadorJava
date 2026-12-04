package com.minhasfinancas.auth;

import com.minhasfinancas.config.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private static final Duration COOKIE_MAX_AGE = Duration.ofDays(30);

    private final AuthService auth;
    private final SessionService sessions;
    private final CsrfService csrf;
    private final AppProperties props;

    public AuthController(AuthService auth, SessionService sessions, CsrfService csrf, AppProperties props) {
        this.auth = auth;
        this.sessions = sessions;
        this.csrf = csrf;
        this.props = props;
    }

    public record MergeRequest(String confirm) {}

    public record ConsentRequest(String termsVersion, String privacyVersion) {}

    @PostMapping("/anonymous")
    public ResponseEntity<Map<String, Object>> anonymous(HttpServletResponse response) {
        Map<String, Object> user = auth.createAnonymous();
        String token = sessions.create((String) user.get("id"), "anonymous");
        setSessionCookie(response, token);
        return ResponseEntity.ok(user);
    }

    @GetMapping("/me")
    public Map<String, Object> me(@RequestAttribute("auth") AuthContext authContext) {
        return auth.me(authContext);
    }

    @GetMapping("/csrf")
    public Map<String, Object> csrf(@RequestAttribute("auth") AuthContext authContext) {
        return Map.of("token", csrf.tokenFor(authContext.token()));
    }

    @PostMapping("/consent")
    public Map<String, Object> consent(@RequestAttribute("auth") AuthContext authContext,
                                       @RequestBody(required = false) ConsentRequest body) {
        String terms = body == null ? null : body.termsVersion();
        String privacy = body == null ? null : body.privacyVersion();
        return auth.recordConsent(authContext, terms, privacy);
    }

    @GetMapping("/google")
    public ResponseEntity<Void> google(@RequestParam(defaultValue = "login") String mode,
                                       @RequestAttribute(value = "auth", required = false) AuthContext authContext) {
        String url = auth.startGoogle(authContext, mode);
        return ResponseEntity.status(302)
                .header(HttpHeaders.LOCATION, url)
                .header(HttpHeaders.SET_COOKIE, stateCookie(url).toString())
                .build();
    }

    @GetMapping("/google/callback")
    public ResponseEntity<Void> callback(@RequestParam(required = false) String code,
                                         @RequestParam(required = false) String state,
                                         @RequestParam(required = false) String error,
                                         @CookieValue(value = "oauth_state", required = false) String stateCookie,
                                         HttpServletRequest request,
                                         HttpServletResponse response) {
        if (error != null || code == null) {
            return redirect(response, "/?google=erro");
        }
        AuthService.LoginResult result = auth.finishGoogle(code, state, stateCookie);
        if (result.sessionToken() != null) {
            setSessionCookie(response, result.sessionToken());
        }
        return redirect(response, result.redirectTo());
    }

    @PostMapping("/link/merge")
    public Map<String, Object> merge(@RequestAttribute("auth") AuthContext authContext,
                                     @RequestBody(required = false) MergeRequest body,
                                     HttpServletResponse response) {
        String confirm = body == null ? null : body.confirm();
        AuthService.LoginResult result = auth.merge(authContext, confirm);
        setSessionCookie(response, result.sessionToken());
        return Map.of("redirectTo", result.redirectTo());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestAttribute("auth") AuthContext authContext,
                                       HttpServletResponse response) {
        sessions.revoke(authContext.token());
        ResponseCookie cookie = ResponseCookie.from(props.session().cookieName(), "")
                .httpOnly(true).secure(props.session().secure()).sameSite("Strict").path("/").maxAge(0).build();
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie.toString()).build();
    }

    private void setSessionCookie(HttpServletResponse response, String token) {
        ResponseCookie cookie = ResponseCookie.from(props.session().cookieName(), token)
                .httpOnly(true)
                .secure(props.session().secure())
                .sameSite("Strict")
                .path("/")
                .maxAge(COOKIE_MAX_AGE)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private ResponseCookie stateCookie(String url) {
        String state = url.replaceAll(".*[?&]state=([^&]+).*", "$1");
        return ResponseCookie.from("oauth_state", state)
                .httpOnly(true).secure(props.session().secure()).sameSite("Lax")
                .path("/api/v1/auth/google").maxAge(Duration.ofMinutes(10)).build();
    }

    private ResponseEntity<Void> redirect(HttpServletResponse response, String location) {
        return ResponseEntity.status(302).header(HttpHeaders.LOCATION, location).build();
    }
}
