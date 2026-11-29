package com.minhasfinancas;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static com.minhasfinancas.TestSupport.JSON;
import static com.minhasfinancas.TestSupport.ORIGIN;
import static com.minhasfinancas.TestSupport.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BackupApiTest {

    @Autowired
    MockMvc mvc;

    @Test
    void excelExportRoundTripsThroughPreview() throws Exception {
        String session = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Mercado", "amountCents", 12345,
                "type", "expense", "categoryId", TestSupport.firstCategoryId(mvc, session)));

        MvcResult export = mvc.perform(get("/api/v1/backup/export.xlsx?month=2026-11")
                .cookie(new jakarta.servlet.http.Cookie("fin-session", session))).andReturn();
        byte[] xlsx = export.getResponse().getContentAsByteArray();
        assertThat(xlsx.length).isGreaterThan(1000);
        assertThat(export.getResponse().getHeader("Content-Disposition")).contains(".xlsx");

        MockMultipartFile file = new MockMultipartFile("file", "backup.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsx);
        MvcResult preview = mvc.perform(multipart("/api/v1/backup/excel/preview").file(file)
                        .cookie(new jakarta.servlet.http.Cookie("fin-session", session))
                        .header("Origin", ORIGIN)
                        .header("X-CSRF-Token", csrf(mvc, session)))
                .andReturn();
        assertThat(preview.getResponse().getStatus()).isEqualTo(200);
        JsonNode items = JSON.readTree(preview.getResponse().getContentAsString()).get("items");
        assertThat(items).hasSize(1);
        assertThat(items.get(0).get("description").asText()).isEqualTo("Mercado");
        assertThat(items.get(0).get("amountCents").asLong()).isEqualTo(12345);
        assertThat(items.get(0).get("type").asText()).isEqualTo("expense");
        assertThat(items.get(0).get("categoryName").asText()).isNotBlank();
    }

    @Test
    void jsonExportThenImportKeepsData() throws Exception {
        String first = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, first, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Exportada", "amountCents", 999, "type", "expense"));
        JsonNode backup = JSON.readTree(TestSupport.get(mvc, first, "/api/v1/backup/export").getContentAsString());
        assertThat(backup.get("version").asInt()).isEqualTo(1);
        assertThat(backup.get("transactions")).hasSize(1);

        String second = TestSupport.anonymous(mvc);
        var imported = TestSupport.post(mvc, second, "/api/v1/backup/import", backup);
        assertThat(imported.getStatus()).isEqualTo(200);
        assertThat(imported.getContentAsString()).contains("\"transactions\":1");
        assertThat(TestSupport.get(mvc, second, "/api/v1/transactions?month=2026-11").getContentAsString())
                .contains("Exportada");
    }

    @Test
    void repeatedJsonImportSkipsExistingDocuments() throws Exception {
        String session = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Uma vez", "amountCents", 500, "type", "expense"));
        JsonNode backup = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/backup/export").getContentAsString());

        String result = TestSupport.post(mvc, session, "/api/v1/backup/import", backup).getContentAsString();
        assertThat(result).contains("\"transactions\":0");
        assertThat(result).contains("\"skipped\"");
    }

    @Test
    void transactionImportIsIdempotentWithinRequest() throws Exception {
        String session = TestSupport.anonymous(mvc);
        List<Map<String, Object>> items = List.of(
                Map.of("date", "2026-11-01", "description", "Café", "amountCents", 700,
                        "type", "expense", "categoryName", "Alimentação"),
                Map.of("date", "2026-11-01", "description", "Café", "amountCents", 700,
                        "type", "expense", "categoryName", "Alimentação"));

        var response = TestSupport.post(mvc, session, "/api/v1/backup/import/transactions",
                Map.of("items", items, "mode", "merge"));
        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(response.getContentAsString()).contains("\"imported\":1").contains("\"skipped\":1");

        String month = TestSupport.get(mvc, session, "/api/v1/transactions?month=2026-11").getContentAsString();
        assertThat(JSON.readTree(month).get("items")).hasSize(1);
    }

    @Test
    void importRejectsDepositWithoutDate() throws Exception {
        String session = TestSupport.anonymous(mvc);
        var response = TestSupport.post(mvc, session, "/api/v1/backup/import", Map.of(
                "goalDeposits", List.of(Map.of("goalId", "x", "amountCents", 100))));
        assertThat(response.getStatus()).isEqualTo(400);
    }

    @Test
    void previewAcceptsNumericHeaderCells() throws Exception {
        byte[] bytes;
        try (org.apache.poi.xssf.usermodel.XSSFWorkbook workbook =
                     new org.apache.poi.xssf.usermodel.XSSFWorkbook();
             java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
            org.apache.poi.ss.usermodel.Sheet sheet = workbook.createSheet("Transações");
            org.apache.poi.ss.usermodel.Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("Descrição");
            header.createCell(1).setCellValue(2026);
            header.createCell(2).setCellValue("Valor");
            org.apache.poi.ss.usermodel.Row row = sheet.createRow(1);
            row.createCell(0).setCellValue("Mercado");
            row.createCell(2).setCellValue(12.34);
            workbook.write(out);
            bytes = out.toByteArray();
        }

        String session = TestSupport.anonymous(mvc);
        MockMultipartFile file = new MockMultipartFile("file", "planilha.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes);
        MvcResult preview = mvc.perform(multipart("/api/v1/backup/excel/preview").file(file)
                        .cookie(new jakarta.servlet.http.Cookie("fin-session", session))
                        .header("Origin", ORIGIN)
                        .header("X-CSRF-Token", csrf(mvc, session)))
                .andReturn();
        assertThat(preview.getResponse().getStatus()).isEqualTo(200);
        JsonNode items = JSON.readTree(preview.getResponse().getContentAsString()).get("items");
        assertThat(items).hasSize(1);
        assertThat(items.get(0).get("amountCents").asLong()).isEqualTo(1234);
    }

    @Test
    void deleteDataWipesEverythingButKeepsSession() throws Exception {
        String session = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Apagar", "amountCents", 100, "type", "expense"));
        assertThat(TestSupport.delete(mvc, session, "/api/v1/account/data").getStatus()).isEqualTo(204);
        assertThat(TestSupport.get(mvc, session, "/api/v1/transactions?month=2026-11").getContentAsString())
                .doesNotContain("Apagar");
        assertThat(TestSupport.get(mvc, session, "/api/v1/categories").getContentAsString())
                .contains("Alimenta");
    }

    @Test
    void deleteAccountEndsSession() throws Exception {
        String session = TestSupport.anonymous(mvc);
        assertThat(TestSupport.delete(mvc, session, "/api/v1/account").getStatus()).isEqualTo(204);
        assertThat(TestSupport.get(mvc, session, "/api/v1/auth/me").getStatus()).isEqualTo(401);
    }
}
