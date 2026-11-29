package com.minhasfinancas.goals;

import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.api.Validation;
import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class GoalService {

    public static final String COLLECTION = "goals";
    public static final String DEPOSITS = "goalDeposits";

    private final Store store;

    public GoalService(Store store) {
        this.store = store;
    }

    public List<Map<String, Object>> list(String ownerId) {
        List<Map<String, Object>> goals = store.query(COLLECTION, Map.of("ownerId", ownerId),
                null, null, null, "createdAt", true, null);
        List<Map<String, Object>> allDeposits = store.query(DEPOSITS, Map.of("ownerId", ownerId),
                null, null, null, "date", true, null);
        Map<String, List<Map<String, Object>>> byGoal = new HashMap<>();
        for (Map<String, Object> deposit : allDeposits) {
            byGoal.computeIfAbsent(Docs.str(deposit, "goalId"), k -> new ArrayList<>()).add(deposit);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> goal : goals) {
            String id = Docs.str(goal, "id");
            List<Map<String, Object>> deposits = byGoal.getOrDefault(id, List.of());
            long deposited = deposits.stream().mapToLong(d -> Docs.lng(d, "amountCents")).sum();
            Map<String, Object> row = new LinkedHashMap<>(goal);
            row.put("depositedCents", deposited);
            row.put("depositCount", deposits.size());
            out.add(row);
        }
        return out;
    }

    public Map<String, Object> create(String ownerId, String name, Long targetCents, String deadline) {
        String id = Validation.newId();
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("ownerId", ownerId);
        doc.put("name", Validation.text(name, "name", 80));
        doc.put("targetCents", Validation.positiveCents(targetCents, "targetCents"));
        Docs.put(doc, "deadline", Validation.optionalDate(deadline, "deadline"));
        doc.put("createdAt", Validation.now());
        store.put(COLLECTION, id, doc);
        doc.put("id", id);
        doc.put("depositedCents", 0L);
        doc.put("depositCount", 0);
        return doc;
    }

    public Map<String, Object> update(String ownerId, String id, String name, Long targetCents, String deadline) {
        Map<String, Object> doc = owned(ownerId, id);
        doc.remove("id");
        doc.put("name", Validation.text(name, "name", 80));
        doc.put("targetCents", Validation.positiveCents(targetCents, "targetCents"));
        doc.remove("deadline");
        Docs.put(doc, "deadline", Validation.optionalDate(deadline, "deadline"));
        doc.put("updatedAt", Validation.now());
        store.put(COLLECTION, id, doc);
        doc.put("id", id);
        return doc;
    }

    public void delete(String ownerId, String id) {
        owned(ownerId, id);
        for (Map<String, Object> deposit : deposits(ownerId, id)) {
            store.delete(DEPOSITS, Docs.str(deposit, "id"));
        }
        store.delete(COLLECTION, id);
    }

    public List<Map<String, Object>> deposits(String ownerId, String goalId) {
        return store.query(DEPOSITS, Map.of("ownerId", ownerId, "goalId", goalId),
                null, null, null, "date", true, null);
    }

    public Map<String, Object> deposit(String ownerId, String goalId, Long amountCents, String date, String note) {
        owned(ownerId, goalId);
        String id = Validation.newId();
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("ownerId", ownerId);
        doc.put("goalId", goalId);
        doc.put("amountCents", Validation.positiveCents(amountCents, "amountCents"));
        doc.put("date", Validation.date(date, "date"));
        Docs.put(doc, "note", Validation.optionalText(note, 200));
        doc.put("createdAt", Validation.now());
        store.put(DEPOSITS, id, doc);
        doc.put("id", id);
        return doc;
    }

    public Map<String, Object> setDepositedTotal(String ownerId, String goalId, Long totalCents) {
        owned(ownerId, goalId);
        long total = Validation.nonNegativeCents(totalCents, "totalCents");
        List<Map<String, Object>> deposits = deposits(ownerId, goalId);
        long current = deposits.stream().mapToLong(d -> Docs.lng(d, "amountCents")).sum();
        long diff = total - current;

        if (diff > 0) {
            if (deposits.isEmpty()) {
                deposit(ownerId, goalId, diff, LocalDate.now().toString(), null);
            } else {
                Map<String, Object> last = deposits.get(deposits.size() - 1);
                changeAmount(last, Docs.lng(last, "amountCents") + diff);
            }
        } else if (diff < 0) {
            long remaining = -diff;
            for (int i = deposits.size() - 1; i >= 0 && remaining > 0; i--) {
                Map<String, Object> item = deposits.get(i);
                long amount = Docs.lng(item, "amountCents");
                if (amount <= remaining) {
                    store.delete(DEPOSITS, Docs.str(item, "id"));
                    remaining -= amount;
                } else {
                    changeAmount(item, amount - remaining);
                    remaining = 0;
                }
            }
        }
        return Map.of("depositedCents", total);
    }

    private void changeAmount(Map<String, Object> doc, long amountCents) {
        String id = Docs.str(doc, "id");
        doc.remove("id");
        doc.put("amountCents", amountCents);
        doc.put("updatedAt", Validation.now());
        store.put(DEPOSITS, id, doc);
    }

    public void deleteDeposit(String ownerId, String goalId, String depositId) {
        owned(ownerId, goalId);
        Map<String, Object> deposit = store.get(DEPOSITS, depositId)
                .orElseThrow(() -> ApiException.notFound("Depósito não encontrado."));
        Validation.ownerMatches(deposit, ownerId);
        if (!goalId.equals(Docs.str(deposit, "goalId"))) {
            throw ApiException.notFound("Depósito não encontrado.");
        }
        store.delete(DEPOSITS, depositId);
    }

    private Map<String, Object> owned(String ownerId, String id) {
        Map<String, Object> doc = store.get(COLLECTION, id)
                .orElseThrow(() -> ApiException.notFound("Objetivo não encontrado."));
        Validation.ownerMatches(doc, ownerId);
        return doc;
    }
}
