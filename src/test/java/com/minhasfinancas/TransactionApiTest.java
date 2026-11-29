package com.minhasfinancas;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static com.minhasfinancas.TestSupport.JSON;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TransactionApiTest {

    @Autowired
    MockMvc mvc;

    private String categoryId(String session) throws Exception {
        return TestSupport.firstCategoryId(mvc, session);
    }

    @Test
    void summaryAddsIncomeAndExpenseInCents() throws Exception {
        String session = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Salário", "amountCents", 500000,
                "type", "income", "paymentMethod", "pix"));
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-07", "description", "Mercado", "amountCents", 12345,
                "type", "expense", "categoryId", categoryId(session)));

        JsonNode summary = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/summary?month=2026-11")
                .getContentAsString());
        assertThat(summary.get("incomeCents").asLong()).isEqualTo(500000);
        assertThat(summary.get("expenseCents").asLong()).isEqualTo(12345);
        assertThat(summary.get("balanceCents").asLong()).isEqualTo(487655);
        assertThat(summary.get("byCategory").get(0).get("expenseCents").asLong()).isEqualTo(12345);
    }

    @Test
    void monthFilterExcludesOtherMonths() throws Exception {
        String session = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-10-31", "description", "Outubro", "amountCents", 1000, "type", "expense"));
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-01", "description", "Novembro", "amountCents", 2000, "type", "expense"));

        String november = TestSupport.get(mvc, session, "/api/v1/transactions?month=2026-11").getContentAsString();
        assertThat(november).contains("Novembro").doesNotContain("Outubro");
    }

    @Test
    void combinedTypeAndCategoryFilterUseAnd() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String category = categoryId(session);
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-02", "description", "Padaria", "amountCents", 500, "type", "expense",
                "categoryId", category));
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-03", "description", "Bônus", "amountCents", 500, "type", "income",
                "categoryId", category));
        TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-04", "description", "Farmácia", "amountCents", 700, "type", "expense"));

        JsonNode items = JSON.readTree(TestSupport.get(mvc, session,
                "/api/v1/transactions?month=2026-11&type=expense&categoryId=" + category).getContentAsString())
                .get("items");
        assertThat(items).hasSize(1);
        assertThat(items.get(0).get("description").asText()).isEqualTo("Padaria");
    }

    @Test
    void installmentsSpreadAcrossMonths() throws Exception {
        String session = TestSupport.anonymous(mvc);
        JsonNode created = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-20", "description", "Notebook", "amountCents", 100000,
                "type", "expense", "installments", 3)).getContentAsString()).get("items");
        assertThat(created).hasSize(3);
        assertThat(created.get(0).get("date").asText()).isEqualTo("2026-11-20");
        assertThat(created.get(1).get("date").asText()).isEqualTo("2026-12-20");
        assertThat(created.get(2).get("date").asText()).isEqualTo("2027-01-20");
        assertThat(created.get(2).get("description").asText()).contains("(3/3)");
        long total = 0;
        for (JsonNode item : created) total += item.get("amountCents").asLong();
        assertThat(total).isEqualTo(100000);
        assertThat(created.get(0).get("amountCents").asLong()).isEqualTo(33333);
        assertThat(created.get(2).get("amountCents").asLong()).isEqualTo(33334);
    }

    @Test
    void invalidPayloadIsRejected() throws Exception {
        String session = TestSupport.anonymous(mvc);
        assertThat(TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Negativo", "amountCents", -100, "type", "expense"))
                .getStatus()).isEqualTo(400);
        assertThat(TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "05/11/2026", "description", "Data", "amountCents", 100, "type", "expense"))
                .getStatus()).isEqualTo(400);
        assertThat(TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Tipo", "amountCents", 100, "type", "transfer"))
                .getStatus()).isEqualTo(400);
        assertThat(TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Pequeno", "amountCents", 2,
                "type", "expense", "installments", 3))
                .getStatus()).isEqualTo(400);
    }

    @Test
    void updateAndDeleteOwnTransaction() throws Exception {
        String session = TestSupport.anonymous(mvc);
        JsonNode created = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "Antes", "amountCents", 100, "type", "expense"))
                .getContentAsString()).get("items");
        String id = created.get(0).get("id").asText();

        var updated = TestSupport.put(mvc, session, "/api/v1/transactions/" + id, Map.of(
                "date", "2026-11-06", "description", "Depois", "amountCents", 250, "type", "expense"));
        assertThat(updated.getStatus()).isEqualTo(200);
        assertThat(updated.getContentAsString()).contains("Depois").contains("250");

        assertThat(TestSupport.delete(mvc, session, "/api/v1/transactions/" + id).getStatus()).isEqualTo(204);
        assertThat(TestSupport.get(mvc, session, "/api/v1/transactions?month=2026-11").getContentAsString())
                .doesNotContain("Depois");
    }

    @Test
    void categoryOfAnotherUserIsRejected() throws Exception {        String owner = TestSupport.anonymous(mvc);
        String other = TestSupport.anonymous(mvc);
        String foreignCategory = categoryId(other);
        int status = TestSupport.post(mvc, owner, "/api/v1/transactions", Map.of(
                "date", "2026-11-05", "description", "X", "amountCents", 100,
                "type", "expense", "categoryId", foreignCategory)).getStatus();
        assertThat(status).isEqualTo(404);
    }

    @Test
    void unknownApiPathIs404Not500() throws Exception {
        String session = TestSupport.anonymous(mvc);
        assertThat(TestSupport.delete(mvc, session, "/api/v1/transactions/").getStatus()).isEqualTo(404);
    }
}
