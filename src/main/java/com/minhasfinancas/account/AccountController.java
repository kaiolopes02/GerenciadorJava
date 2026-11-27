package com.minhasfinancas.account;

import com.minhasfinancas.auth.AuthContext;
import com.minhasfinancas.auth.AuthService;
import com.minhasfinancas.auth.SessionService;
import com.minhasfinancas.categories.CategoryService;
import com.minhasfinancas.config.AppProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class AccountController {

    private final AuthService auth;
    private final CategoryService categories;
    private final SessionService sessions;
    private final AppProperties props;

    public AccountController(AuthService auth, CategoryService categories, SessionService sessions,
                             AppProperties props) {
        this.auth = auth;
        this.categories = categories;
        this.sessions = sessions;
        this.props = props;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "ok");
    }

    @DeleteMapping("/account/data")
    public ResponseEntity<Void> deleteData(@RequestAttribute("auth") AuthContext authContext) {
        auth.deleteData(authContext.userId());
        categories.seed(authContext.userId());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/account")
    public ResponseEntity<Void> deleteAccount(@RequestAttribute("auth") AuthContext authContext) {
        sessions.revoke(authContext.token());
        auth.deleteUser(authContext.userId());
        ResponseCookie cookie = ResponseCookie.from(props.session().cookieName(), "")
                .httpOnly(true).secure(props.session().secure()).sameSite("Strict").path("/").maxAge(0).build();
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie.toString()).build();
    }
}
