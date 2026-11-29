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
class GoalDebtApiTest {

    @Autowired
    MockMvc mvc;

    @Test
    void goalAccumulatesDeposits() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String goalId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/goals", Map.of(
                "name", "Reserva", "targetCents", 100000, "deadline", "2027-06-30"))
                .getContentAsString()).get("id").asText();

        assertThat(TestSupport.post(mvc, session, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 25000, "date", "2026-11-10", "note", "Mês 1")).getStatus()).isEqualTo(201);
        assertThat(TestSupport.post(mvc, session, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 15000, "date", "2026-11-20")).getStatus()).isEqualTo(201);

        JsonNode goal = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/goals").getContentAsString())
                .get("items").get(0);
        assertThat(goal.get("depositedCents").asLong()).isEqualTo(40000);
        assertThat(goal.get("depositCount").asInt()).isEqualTo(2);
        assertThat(goal.get("targetCents").asLong()).isEqualTo(100000);
    }

    @Test
    void deletingGoalRemovesDeposits() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String goalId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/goals", Map.of(
                "name", "Viagem", "targetCents", 50000)).getContentAsString()).get("id").asText();
        TestSupport.post(mvc, session, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 1000, "date", "2026-11-10"));
        assertThat(TestSupport.delete(mvc, session, "/api/v1/goals/" + goalId).getStatus()).isEqualTo(204);
        assertThat(TestSupport.get(mvc, session, "/api/v1/goals").getContentAsString()).doesNotContain("Viagem");
    }

    @Test
    void debtPaymentsReduceRemaining() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String debtId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/debts", Map.of(
                "name", "Cartão", "kind", "payable", "totalCents", 200000, "dueDate", "2026-12-10"))
                .getContentAsString()).get("id").asText();

        TestSupport.post(mvc, session, "/api/v1/debts/" + debtId + "/payments", Map.of(
                "amountCents", 50000, "date", "2026-11-15"));

        JsonNode debt = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/debts?kind=payable").getContentAsString())
                .get("items").get(0);
        assertThat(debt.get("paidCents").asLong()).isEqualTo(50000);
        assertThat(debt.get("remainingCents").asLong()).isEqualTo(150000);
        assertThat(debt.get("settled").asBoolean()).isFalse();

        TestSupport.post(mvc, session, "/api/v1/debts/" + debtId + "/payments", Map.of(
                "amountCents", 150000, "date", "2026-11-20"));
        JsonNode settled = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/debts").getContentAsString())
                .get("items").get(0);
        assertThat(settled.get("remainingCents").asLong()).isZero();
        assertThat(settled.get("settled").asBoolean()).isTrue();
    }

    @Test
    void debtTabsAreFilteredByKind() throws Exception {
        String session = TestSupport.anonymous(mvc);
        TestSupport.post(mvc, session, "/api/v1/debts", Map.of(
                "name", "Devo", "kind", "payable", "totalCents", 100));
        TestSupport.post(mvc, session, "/api/v1/debts", Map.of(
                "name", "Recebo", "kind", "receivable", "totalCents", 200));

        JsonNode payable = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/debts?kind=payable").getContentAsString())
                .get("items");
        assertThat(payable).hasSize(1);
        assertThat(payable.get(0).get("name").asText()).isEqualTo("Devo");
    }

    @Test
    void goalAndDebtValuesCanBeUpdated() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String goalId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/goals", Map.of(
                "name", "Reserva", "targetCents", 100000, "deadline", "2027-06-30"))
                .getContentAsString()).get("id").asText();
        String debtId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/debts", Map.of(
                "name", "Cartão", "kind", "payable", "totalCents", 200000, "dueDate", "2026-12-10"))
                .getContentAsString()).get("id").asText();

        assertThat(TestSupport.put(mvc, session, "/api/v1/goals/" + goalId, Map.of(
                "name", "Reserva", "targetCents", 150000, "deadline", "2027-06-30")).getStatus()).isEqualTo(200);
        assertThat(TestSupport.put(mvc, session, "/api/v1/debts/" + debtId, Map.of(
                "name", "Cartão", "kind", "payable", "totalCents", 250000,
                "dueDate", "2026-12-10")).getStatus()).isEqualTo(200);

        JsonNode goal = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/goals").getContentAsString())
                .get("items").get(0);
        assertThat(goal.get("targetCents").asLong()).isEqualTo(150000);

        JsonNode debt = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/debts").getContentAsString())
                .get("items").get(0);
        assertThat(debt.get("totalCents").asLong()).isEqualTo(250000);
        assertThat(debt.get("remainingCents").asLong()).isEqualTo(250000);
    }

    @Test
    void depositedAndPaidTotalsCanBeEdited() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String goalId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/goals", Map.of(
                "name", "Reserva", "targetCents", 100000)).getContentAsString()).get("id").asText();
        String debtId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/debts", Map.of(
                "name", "Cartão", "kind", "payable", "totalCents", 200000)).getContentAsString())
                .get("id").asText();

        TestSupport.post(mvc, session, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 25000, "date", "2026-11-10"));
        TestSupport.post(mvc, session, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 15000, "date", "2026-11-20"));
        TestSupport.post(mvc, session, "/api/v1/debts/" + debtId + "/payments", Map.of(
                "amountCents", 50000, "date", "2026-11-15"));

        assertThat(TestSupport.put(mvc, session, "/api/v1/goals/" + goalId + "/deposits/total",
                Map.of("totalCents", 30000)).getStatus()).isEqualTo(200);
        assertThat(TestSupport.put(mvc, session, "/api/v1/goals/" + goalId + "/deposits/total",
                Map.of("totalCents", 50000)).getStatus()).isEqualTo(200);
        assertThat(TestSupport.put(mvc, session, "/api/v1/debts/" + debtId + "/payments/total",
                Map.of("totalCents", 30000)).getStatus()).isEqualTo(200);

        JsonNode goal = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/goals").getContentAsString())
                .get("items").get(0);
        assertThat(goal.get("depositedCents").asLong()).isEqualTo(50000);
        assertThat(goal.get("depositCount").asInt()).isEqualTo(2);

        JsonNode debt = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/debts").getContentAsString())
                .get("items").get(0);
        assertThat(debt.get("paidCents").asLong()).isEqualTo(30000);
        assertThat(debt.get("remainingCents").asLong()).isEqualTo(170000);
        assertThat(debt.get("settled").asBoolean()).isFalse();

        assertThat(TestSupport.put(mvc, session, "/api/v1/goals/" + goalId + "/deposits/total",
                Map.of("totalCents", 0)).getStatus()).isEqualTo(200);
        JsonNode cleared = JSON.readTree(TestSupport.get(mvc, session, "/api/v1/goals").getContentAsString())
                .get("items").get(0);
        assertThat(cleared.get("depositedCents").asLong()).isZero();
        assertThat(cleared.get("depositCount").asInt()).isZero();

        assertThat(TestSupport.put(mvc, session, "/api/v1/goals/" + goalId + "/deposits/total",
                Map.of("totalCents", -1)).getStatus()).isEqualTo(400);
    }

    @Test
    void editingTotalsAdjustsNewestEntriesFirst() throws Exception {
        String session = TestSupport.anonymous(mvc);
        String goalId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/goals", Map.of(
                "name", "Reserva", "targetCents", 100000)).getContentAsString()).get("id").asText();
        String debtId = JSON.readTree(TestSupport.post(mvc, session, "/api/v1/debts", Map.of(
                "name", "Cartão", "kind", "payable", "totalCents", 200000)).getContentAsString())
                .get("id").asText();

        TestSupport.post(mvc, session, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 25000, "date", "2026-11-10"));
        TestSupport.post(mvc, session, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 15000, "date", "2026-11-20"));
        TestSupport.post(mvc, session, "/api/v1/debts/" + debtId + "/payments", Map.of(
                "amountCents", 50000, "date", "2026-11-10"));
        TestSupport.post(mvc, session, "/api/v1/debts/" + debtId + "/payments", Map.of(
                "amountCents", 30000, "date", "2026-11-20"));

        TestSupport.put(mvc, session, "/api/v1/goals/" + goalId + "/deposits/total", Map.of("totalCents", 50000));
        JsonNode deposits = JSON.readTree(TestSupport.get(mvc, session,
                "/api/v1/goals/" + goalId + "/deposits").getContentAsString()).get("items");
        assertThat(deposits).hasSize(2);
        assertThat(entryAmount(deposits, "2026-11-20")).isEqualTo(25000);
        assertThat(entryAmount(deposits, "2026-11-10")).isEqualTo(25000);

        TestSupport.put(mvc, session, "/api/v1/goals/" + goalId + "/deposits/total", Map.of("totalCents", 10000));
        JsonNode reduced = JSON.readTree(TestSupport.get(mvc, session,
                "/api/v1/goals/" + goalId + "/deposits").getContentAsString()).get("items");
        assertThat(reduced).hasSize(1);
        assertThat(entryAmount(reduced, "2026-11-10")).isEqualTo(10000);

        TestSupport.put(mvc, session, "/api/v1/debts/" + debtId + "/payments/total", Map.of("totalCents", 100000));
        JsonNode payments = JSON.readTree(TestSupport.get(mvc, session,
                "/api/v1/debts/" + debtId + "/payments").getContentAsString()).get("items");
        assertThat(payments).hasSize(2);
        assertThat(entryAmount(payments, "2026-11-20")).isEqualTo(50000);
        assertThat(entryAmount(payments, "2026-11-10")).isEqualTo(50000);

        TestSupport.put(mvc, session, "/api/v1/debts/" + debtId + "/payments/total", Map.of("totalCents", 20000));
        JsonNode reducedPayments = JSON.readTree(TestSupport.get(mvc, session,
                "/api/v1/debts/" + debtId + "/payments").getContentAsString()).get("items");
        assertThat(reducedPayments).hasSize(1);
        assertThat(entryAmount(reducedPayments, "2026-11-10")).isEqualTo(20000);
    }

    private static long entryAmount(JsonNode items, String date) {
        for (JsonNode item : items) {
            if (date.equals(item.get("date").asText())) return item.get("amountCents").asLong();
        }
        throw new AssertionError("sem lançamento em " + date);
    }

    @Test
    void foreignGoalAndDebtAreNotFound() throws Exception {
        String owner = TestSupport.anonymous(mvc);
        String attacker = TestSupport.anonymous(mvc);
        String goalId = JSON.readTree(TestSupport.post(mvc, owner, "/api/v1/goals", Map.of(
                "name", "Privado", "targetCents", 1000)).getContentAsString()).get("id").asText();
        String debtId = JSON.readTree(TestSupport.post(mvc, owner, "/api/v1/debts", Map.of(
                "name", "Privada", "kind", "payable", "totalCents", 1000)).getContentAsString()).get("id").asText();

        assertThat(TestSupport.post(mvc, attacker, "/api/v1/goals/" + goalId + "/deposits", Map.of(
                "amountCents", 100, "date", "2026-11-10")).getStatus()).isEqualTo(404);
        assertThat(TestSupport.post(mvc, attacker, "/api/v1/debts/" + debtId + "/payments", Map.of(
                "amountCents", 100, "date", "2026-11-10")).getStatus()).isEqualTo(404);
        assertThat(TestSupport.delete(mvc, attacker, "/api/v1/goals/" + goalId).getStatus()).isEqualTo(404);
        assertThat(TestSupport.put(mvc, attacker, "/api/v1/goals/" + goalId, Map.of(
                "name", "Invadido", "targetCents", 2000)).getStatus()).isEqualTo(404);
        assertThat(TestSupport.put(mvc, attacker, "/api/v1/debts/" + debtId, Map.of(
                "name", "Invadida", "kind", "payable", "totalCents", 2000)).getStatus()).isEqualTo(404);
        assertThat(TestSupport.put(mvc, attacker, "/api/v1/goals/" + goalId + "/deposits/total",
                Map.of("totalCents", 2000)).getStatus()).isEqualTo(404);
        assertThat(TestSupport.put(mvc, attacker, "/api/v1/debts/" + debtId + "/payments/total",
                Map.of("totalCents", 2000)).getStatus()).isEqualTo(404);
    }

    @Test
    void invalidDebtKindIsRejected() throws Exception {
        String session = TestSupport.anonymous(mvc);
        assertThat(TestSupport.post(mvc, session, "/api/v1/debts", Map.of(
                "name", "X", "kind", "outro", "totalCents", 100)).getStatus()).isEqualTo(400);
    }
}
