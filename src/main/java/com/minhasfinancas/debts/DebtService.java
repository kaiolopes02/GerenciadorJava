package com.minhasfinancas.debts;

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
public class DebtService {

    public static final String COLLECTION = "debts";
    public static final String PAYMENTS = "debtPayments";

    private final Store store;

    public DebtService(Store store) {
        this.store = store;
    }

    public List<Map<String, Object>> list(String ownerId, String kind) {
        List<Map<String, Object>> debts = store.query(COLLECTION, Map.of("ownerId", ownerId),
                null, null, null, "createdAt", true, null);
        List<Map<String, Object>> allPayments = store.query(PAYMENTS, Map.of("ownerId", ownerId),
                null, null, null, "date", true, null);
        Map<String, List<Map<String, Object>>> byDebt = new HashMap<>();
        for (Map<String, Object> payment : allPayments) {
            byDebt.computeIfAbsent(Docs.str(payment, "debtId"), k -> new ArrayList<>()).add(payment);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> debt : debts) {
            if (kind != null && !kind.isBlank() && !kind.equals(Docs.str(debt, "kind"))) continue;
            String id = Docs.str(debt, "id");
            List<Map<String, Object>> payments = byDebt.getOrDefault(id, List.of());
            long paid = payments.stream().mapToLong(p -> Docs.lng(p, "amountCents")).sum();
            long total = Docs.lng(debt, "totalCents");
            Map<String, Object> row = new LinkedHashMap<>(debt);
            row.put("paidCents", paid);
            row.put("remainingCents", Math.max(0, total - paid));
            row.put("paymentCount", payments.size());
            row.put("settled", paid >= total);
            out.add(row);
        }
        return out;
    }

    public Map<String, Object> create(String ownerId, String name, String kind, Long totalCents, String dueDate) {
        String id = Validation.newId();
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("ownerId", ownerId);
        doc.put("name", Validation.text(name, "name", 80));
        doc.put("kind", Validation.oneOf(kind, Validation.DEBT_KINDS, "kind"));
        doc.put("totalCents", Validation.positiveCents(totalCents, "totalCents"));
        Docs.put(doc, "dueDate", Validation.optionalDate(dueDate, "dueDate"));
        doc.put("createdAt", Validation.now());
        store.put(COLLECTION, id, doc);
        doc.put("id", id);
        doc.put("paidCents", 0L);
        doc.put("remainingCents", doc.get("totalCents"));
        doc.put("paymentCount", 0);
        doc.put("settled", false);
        return doc;
    }

    public Map<String, Object> update(String ownerId, String id, String name, String kind,
                                      Long totalCents, String dueDate) {
        Map<String, Object> doc = owned(ownerId, id);
        doc.remove("id");
        doc.put("name", Validation.text(name, "name", 80));
        doc.put("kind", Validation.oneOf(kind, Validation.DEBT_KINDS, "kind"));
        doc.put("totalCents", Validation.positiveCents(totalCents, "totalCents"));
        doc.remove("dueDate");
        Docs.put(doc, "dueDate", Validation.optionalDate(dueDate, "dueDate"));
        doc.put("updatedAt", Validation.now());
        store.put(COLLECTION, id, doc);
        doc.put("id", id);
        return doc;
    }

    public void delete(String ownerId, String id) {
        owned(ownerId, id);
        for (Map<String, Object> payment : payments(ownerId, id)) {
            store.delete(PAYMENTS, Docs.str(payment, "id"));
        }
        store.delete(COLLECTION, id);
    }

    public List<Map<String, Object>> payments(String ownerId, String debtId) {
        return store.query(PAYMENTS, Map.of("ownerId", ownerId, "debtId", debtId),
                null, null, null, "date", true, null);
    }

    public Map<String, Object> pay(String ownerId, String debtId, Long amountCents, String date, String note) {
        owned(ownerId, debtId);
        String id = Validation.newId();
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("ownerId", ownerId);
        doc.put("debtId", debtId);
        doc.put("amountCents", Validation.positiveCents(amountCents, "amountCents"));
        doc.put("date", Validation.date(date, "date"));
        Docs.put(doc, "note", Validation.optionalText(note, 200));
        doc.put("createdAt", Validation.now());
        store.put(PAYMENTS, id, doc);
        doc.put("id", id);
        return doc;
    }

    public Map<String, Object> setPaidTotal(String ownerId, String debtId, Long totalCents) {
        owned(ownerId, debtId);
        long total = Validation.nonNegativeCents(totalCents, "totalCents");
        List<Map<String, Object>> payments = payments(ownerId, debtId);
        long current = payments.stream().mapToLong(p -> Docs.lng(p, "amountCents")).sum();
        long diff = total - current;

        if (diff > 0) {
            if (payments.isEmpty()) {
                pay(ownerId, debtId, diff, LocalDate.now().toString(), null);
            } else {
                Map<String, Object> last = payments.get(payments.size() - 1);
                changeAmount(last, Docs.lng(last, "amountCents") + diff);
            }
        } else if (diff < 0) {
            long remaining = -diff;
            for (int i = payments.size() - 1; i >= 0 && remaining > 0; i--) {
                Map<String, Object> item = payments.get(i);
                long amount = Docs.lng(item, "amountCents");
                if (amount <= remaining) {
                    store.delete(PAYMENTS, Docs.str(item, "id"));
                    remaining -= amount;
                } else {
                    changeAmount(item, amount - remaining);
                    remaining = 0;
                }
            }
        }
        return Map.of("paidCents", total);
    }

    private void changeAmount(Map<String, Object> doc, long amountCents) {
        String id = Docs.str(doc, "id");
        doc.remove("id");
        doc.put("amountCents", amountCents);
        doc.put("updatedAt", Validation.now());
        store.put(PAYMENTS, id, doc);
    }

    public void deletePayment(String ownerId, String debtId, String paymentId) {
        owned(ownerId, debtId);
        Map<String, Object> payment = store.get(PAYMENTS, paymentId)
                .orElseThrow(() -> ApiException.notFound("Pagamento não encontrado."));
        Validation.ownerMatches(payment, ownerId);
        if (!debtId.equals(Docs.str(payment, "debtId"))) {
            throw ApiException.notFound("Pagamento não encontrado.");
        }
        store.delete(PAYMENTS, paymentId);
    }

    private Map<String, Object> owned(String ownerId, String id) {
        Map<String, Object> doc = store.get(COLLECTION, id)
                .orElseThrow(() -> ApiException.notFound("Dívida não encontrada."));
        Validation.ownerMatches(doc, ownerId);
        return doc;
    }
}
