package com.minhasfinancas.auth;

import com.minhasfinancas.store.InMemoryStore;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

class SessionTtlTest {
    @Test
    void googleSessionLastsSevenDaysIdleAndThirtyDaysAbsolute() {
        assertThat(SessionService.GOOGLE_IDLE).isEqualTo(Duration.ofDays(7));
        assertThat(SessionService.GOOGLE_ABSOLUTE).isEqualTo(Duration.ofDays(30));
    }

    @Test
    void absoluteWindowIsNotShorterThanIdleWindow() {
        assertThat(SessionService.GOOGLE_ABSOLUTE).isGreaterThanOrEqualTo(SessionService.GOOGLE_IDLE);
        assertThat(SessionService.ANON_ABSOLUTE).isGreaterThanOrEqualTo(SessionService.ANON_IDLE);
    }

    @Test
    void revokeAllAlsoClearsTheLocalCache() {
        SessionService sessions = new SessionService(new InMemoryStore());
        String token = sessions.create("user", "anonymous");
        assertThat(sessions.resolve(token)).isPresent();

        sessions.revokeAllForUser("user");

        assertThat(sessions.resolve(token)).isEmpty();
    }
}
