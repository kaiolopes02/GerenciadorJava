package com.minhasfinancas.config;

import com.google.auth.oauth2.AccessToken;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.firestore.Firestore;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.cloud.FirestoreClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Path;
import java.util.Base64;

@Configuration
@ConditionalOnProperty(name = "app.store", havingValue = "firestore", matchIfMissing = true)
public class FirebaseConfig {

    @Bean
    public Firestore firestore(AppProperties props) throws IOException {
        AppProperties.Firebase fb = props.firebase();
        String emulator = System.getenv("FIRESTORE_EMULATOR_HOST");
        String projectId = emulator != null || fb.projectId() == null || fb.projectId().isBlank()
                ? (fb.projectId() == null || fb.projectId().isBlank() ? "demo-minhas-financas" : fb.projectId())
                : fb.projectId();

        FirebaseOptions.Builder builder = FirebaseOptions.builder().setProjectId(projectId);
        if (emulator != null) {
            builder.setCredentials(GoogleCredentials.create(new AccessToken("owner", null)));
        } else if (fb.credentialsBase64() != null && !fb.credentialsBase64().isBlank()) {
            byte[] decoded = Base64.getDecoder().decode(fb.credentialsBase64().trim());
            try (InputStream in = new ByteArrayInputStream(decoded)) {
                builder.setCredentials(GoogleCredentials.fromStream(in));
            }
        } else if (fb.credentialsFile() != null && !fb.credentialsFile().isBlank()) {
            Path path = Path.of(fb.credentialsFile());
            if (!path.toFile().isFile()) {
                throw new IllegalStateException("Credencial Firebase não encontrada: " + path.toAbsolutePath());
            }
            try (InputStream in = new FileInputStream(path.toFile())) {
                builder.setCredentials(GoogleCredentials.fromStream(in));
            }
        } else {
            throw new IllegalStateException(
                    "Configure FIREBASE_SERVICE_ACCOUNT_B64 ou FIREBASE_SERVICE_ACCOUNT_FILE.");
        }

        FirebaseApp app = FirebaseApp.getApps().isEmpty()
                ? FirebaseApp.initializeApp(builder.build())
                : FirebaseApp.getInstance();
        return FirestoreClient.getFirestore(app);
    }
}
