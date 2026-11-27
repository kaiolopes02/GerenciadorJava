package com.minhasfinancas.jobs;

import com.minhasfinancas.auth.AuthService;
import com.minhasfinancas.config.AppProperties;
import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

@Component
public class RetentionJob {

    private static final Logger log = LoggerFactory.getLogger(RetentionJob.class);

    private final Store store;
    private final AuthService auth;
    private final AppProperties props;

    public RetentionJob(Store store, AuthService auth, AppProperties props) {
        this.store = store;
        this.auth = auth;
        this.props = props;
    }

    @Scheduled(cron = "0 20 3 * * *")
    public void purge() {
        Instant cutoff = Instant.now().minus(props.retention().anonymousDays(), ChronoUnit.DAYS);
        int removed = 0;
        for (Map<String, Object> user : store.query("users", Map.of("kind", "anonymous"),
                null, null, null, null, false, null)) {
            String lastSeen = Docs.str(user, "lastSeenAt");
            if (lastSeen == null) continue;
            if (Instant.parse(lastSeen).isBefore(cutoff)) {
                auth.deleteUser(Docs.str(user, "id"));
                removed++;
            }
        }
        Instant now = Instant.now();
        for (Map<String, Object> state : store.query("oauthStates", Map.of(), null, null, null, null, false, null)) {
            String expires = Docs.str(state, "expiresAt");
            if (expires != null && Instant.parse(expires).isBefore(now)) {
                store.delete("oauthStates", Docs.str(state, "id"));
            }
        }
        for (Map<String, Object> ticket : store.query("linkTickets", Map.of(), null, null, null, null, false, null)) {
            String expires = Docs.str(ticket, "expiresAt");
            if (expires != null && Instant.parse(expires).isBefore(now)) {
                store.delete("linkTickets", Docs.str(ticket, "id"));
            }
        }
        log.info("retenção: {} contas anônimas removidas", removed);
    }
}
