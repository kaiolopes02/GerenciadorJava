package com.minhasfinancas.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        String publicBaseUrl,
        List<String> allowedOrigins,
        boolean trustProxy,
        String store,
        Session session,
        Google google,
        Firebase firebase,
        Retention retention,
        RateLimit rateLimit,
        String lgpdContact,
        Legal legal
) {
    public record Session(String cookieName, boolean secure) {}

    public record Legal(String termsVersion, String privacyVersion) {}

    public record Google(String clientId, String clientSecret) {
        public boolean configured() {
            return clientId != null && !clientId.isBlank()
                    && clientSecret != null && !clientSecret.isBlank();
        }
    }

    public record Firebase(String projectId, String credentialsBase64, String credentialsFile) {}

    public record Retention(int anonymousDays) {}

    public record RateLimit(int anonPerHour, int anonPerDay, int writePerMinute) {}
}
