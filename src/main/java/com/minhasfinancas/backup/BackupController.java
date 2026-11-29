package com.minhasfinancas.backup;

import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.auth.AuthContext;
import com.minhasfinancas.auth.RateLimiter;
import com.minhasfinancas.config.AppProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/backup")
public class BackupController {

    private final BackupService backup;
    private final RateLimiter limiter;
    private final AppProperties props;

    public BackupController(BackupService backup, RateLimiter limiter, AppProperties props) {
        this.backup = backup;
        this.limiter = limiter;
        this.props = props;
    }

    public record ImportRequest(List<Map<String, Object>> items, String mode) {}

    @GetMapping("/export")
    public ResponseEntity<Map<String, Object>> exportJson(@RequestAttribute("auth") AuthContext auth) {
        String filename = "minhas-financas-" + LocalDate.now() + ".json";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.APPLICATION_JSON)
                .body(backup.exportJson(auth.userId()));
    }

    @PostMapping("/import")
    public Map<String, Object> importJson(@RequestAttribute("auth") AuthContext auth,
                                          @RequestBody Map<String, Object> body) {
        int items = 0;
        for (Object value : body.values()) {
            if (value instanceof List<?> list) items += list.size();
        }
        chargeWrites(auth, items);
        return backup.importJson(auth.userId(), body);
    }

    @GetMapping("/export.xlsx")
    public ResponseEntity<byte[]> exportExcel(@RequestAttribute("auth") AuthContext auth,
                                              @RequestParam(required = false) String month) {
        byte[] bytes = backup.exportExcel(auth.userId(), month);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"minhas-financas-" + LocalDate.now() + ".xlsx\"")
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(bytes);
    }

    @PostMapping("/excel/preview")
    public Map<String, Object> preview(@RequestAttribute("auth") AuthContext auth,
                                       @RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) throw new IllegalArgumentException("Arquivo vazio.");
        if (file.getSize() > 5 * 1024 * 1024) throw new IllegalArgumentException("Arquivo acima de 5 MB.");
        return backup.previewExcel(auth.userId(), file.getBytes());
    }

    @PostMapping("/import/transactions")
    public Map<String, Object> importTransactions(@RequestAttribute("auth") AuthContext auth,
                                                  @RequestBody ImportRequest body) {
        chargeWrites(auth, body.items() == null ? 0 : body.items().size());
        return backup.importTransactions(auth.userId(), body.items(), body.mode());
    }

    // Imports spend one write budget unit per 100 documents, not one per request.
    private void chargeWrites(AuthContext auth, int items) {
        int cost = Math.max(1, (items + 99) / 100);
        if (!limiter.allow("docwrite:" + auth.userId(), props.rateLimit().writePerMinute(),
                Duration.ofMinutes(1), cost)) {
            throw ApiException.tooManyRequests("Muitas importações. Aguarde um instante.");
        }
    }
}
