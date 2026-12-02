package com.minhasfinancas;

import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityFixTest {

    @Autowired
    MockMvc mvc;

    @Test
    void matrixParameterPathStillRequiresAuth() throws Exception {
        mvc.perform(get("/api;/v1/transactions")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api;/v1/auth/anonymous")).andExpect(status().isForbidden());
    }

    @Test
    void percentEncodedApiPathStillRequiresAuth() throws Exception {
        // Sem decodificar o path, o filtro veria "/%61pi/..." e liberaria a rota.
        mvc.perform(get(java.net.URI.create("/%61pi/v1/transactions")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void backupImportCannotStoreTypeConfusedAmounts() throws Exception {
        String session = TestSupport.anonymous(mvc);
        var response = TestSupport.post(mvc, session, "/api/v1/backup/import", Map.of(
                "transactions", List.of(Map.of(
                        "date", "2026-11-05", "description", "veneno",
                        "amountCents", "abc", "type", "expense"))));
        assertThat(response.getStatus()).isEqualTo(400);
        // A listagem continua saudável: nenhum documento inválido entrou.
        assertThat(TestSupport.get(mvc, session, "/api/v1/transactions?month=2026-11").getStatus())
                .isEqualTo(200);
    }

    @Test
    void anonymousCreationRejectsForeignOrigin() throws Exception {
        mvc.perform(post("/api/v1/auth/anonymous").header("Origin", "https://evil.example"))
                .andExpect(status().isForbidden());
    }

    @Test
    void importCannotOverwriteForeignDocument() throws Exception {
        String victim = TestSupport.anonymous(mvc);
        String attacker = TestSupport.anonymous(mvc);

        var created = TestSupport.post(mvc, victim, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "vitima", "amountCents", 100, "type", "expense"));
        String victimId = TestSupport.JSON.readTree(created.getContentAsString())
                .get("items").get(0).get("id").asText();

        var imported = TestSupport.post(mvc, attacker, "/api/v1/backup/import", Map.of(
                "transactions", List.of(Map.of(
                        "id", victimId, "date", "2026-11-05", "description", "atacante",
                        "amountCents", 1, "type", "expense"))));
        assertThat(imported.getStatus()).isEqualTo(200);

        String victimList = TestSupport.get(mvc, victim, "/api/v1/transactions?month=2026-11")
                .getContentAsString();
        assertThat(victimList).contains(victimId).contains("vitima");

        String attackerList = TestSupport.get(mvc, attacker, "/api/v1/transactions?month=2026-11")
                .getContentAsString();
        assertThat(attackerList).contains("atacante").doesNotContain(victimId);
    }

    @Test
    void oversizedJsonBodyRejectedBeforeBinding() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String body = "{\"transactions\":[\"" + "a".repeat(9 * 1024 * 1024) + "\"]}";
        mvc.perform(post("/api/v1/backup/import")
                        .cookie(new jakarta.servlet.http.Cookie("fin-session", session))
                        .header("Origin", TestSupport.ORIGIN)
                        .header("X-CSRF-Token", TestSupport.csrf(mvc, session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is(413));
    }

    @Test
    void xlsxWithOversizedPartRejectedBeforeDomParse() throws Exception {
        byte[] bytes;
        try (XSSFWorkbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Transações");
            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("Descrição");
            header.createCell(1).setCellValue("Valor");
            for (int i = 1; i <= 6000; i++) {
                Row row = sheet.createRow(i);
                row.createCell(0).setCellValue("a".repeat(1000) + i);
                row.createCell(1).setCellValue(1.0);
            }
            workbook.write(out);
            bytes = out.toByteArray();
        }

        String session = TestSupport.anonymous(mvc);
        MockMultipartFile file = new MockMultipartFile("file", "grande.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes);
        mvc.perform(multipart("/api/v1/backup/excel/preview")
                        .file(file)
                        .cookie(new jakarta.servlet.http.Cookie("fin-session", session))
                        .header("Origin", TestSupport.ORIGIN)
                        .header("X-CSRF-Token", TestSupport.csrf(mvc, session)))
                .andExpect(status().isBadRequest());
    }
}
