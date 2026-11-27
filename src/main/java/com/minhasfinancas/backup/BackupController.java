package com.minhasfinancas.backup;

import com.minhasfinancas.auth.AuthContext;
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
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/backup")
public class BackupController {

    private final BackupService backup;

    public BackupController(BackupService backup) {
        this.backup = backup;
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
        return backup.importTransactions(auth.userId(), body.items(), body.mode());
    }
}
