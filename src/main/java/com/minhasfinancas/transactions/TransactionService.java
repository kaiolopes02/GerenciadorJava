package com.minhasfinancas.transactions;

import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.api.Validation;
import com.minhasfinancas.categories.CategoryService;
import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class TransactionService {

    public static final String COLLECTION = "transactions";
    public static final String TRASH = "transactions_trash";
    private static final int MAX_MONTH_ITEMS = 2000;
    public static final int MAX_BULK = 200;

    private final Store store;
    private final CategoryService categories;

    public TransactionService(Store store, CategoryService categories) {
        this.store = store;
        this.categories = categories;
    }

    public record TxInput(String date, String description, Long amountCents, String type,
                          String categoryId, String paymentMethod, Integer installments, String note) {}

    public record BulkInput(List<String> ids, String action, String categoryId) {}

    public List<Map<String, Object>> list(String ownerId, String month, String type, String categoryId) {
        String safeMonth = Validation.month(month);
        List<Map<String, Object>> docs = store.query(COLLECTION, Map.of("ownerId", ownerId),
                "date", Validation.monthStart(safeMonth), Validation.monthEnd(safeMonth), "date", true, MAX_MONTH_ITEMS);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> doc : docs) {
            if (type != null && !type.isBlank() && !type.equals(Docs.str(doc, "type"))) continue;
            if (categoryId != null && !categoryId.isBlank() && !categoryId.equals(Docs.str(doc, "categoryId"))) continue;
            out.add(doc);
        }
        return out;
    }

    public List<Map<String, Object>> create(String ownerId, TxInput input) {
        String date = Validation.date(input.date(), "date");
        String description = Validation.text(input.description(), "description", 120);
        long amount = Validation.positiveCents(input.amountCents(), "amountCents");
        String type = Validation.oneOf(input.type(), Validation.TX_TYPES, "type");
        String payment = input.paymentMethod() == null || input.paymentMethod().isBlank()
                ? "pix" : Validation.oneOf(input.paymentMethod(), Validation.PAYMENT_METHODS, "paymentMethod");
        String categoryId = validateCategory(ownerId, input.categoryId());
        String note = Validation.optionalText(input.note(), 300);
        int installments = input.installments() == null ? 1 : input.installments();
        if (installments < 1 || installments > 48) throw ApiException.badRequest("installments deve ficar entre 1 e 48.");

        String group = installments > 1 ? Validation.newId() : null;
        long perInstallment = amount / installments;
        if (perInstallment == 0) throw ApiException.badRequest("Valor pequeno demais para o número de parcelas.");
        LocalDate base = LocalDate.parse(date);
        List<Map<String, Object>> created = new ArrayList<>();
        for (int i = 0; i < installments; i++) {
            long cents = i == installments - 1 ? amount - perInstallment * (installments - 1) : perInstallment;
            Map<String, Object> doc = new LinkedHashMap<>();
            doc.put("ownerId", ownerId);
            doc.put("date", base.plusMonths(i).toString());
            doc.put("description", installments > 1 ? description + " (" + (i + 1) + "/" + installments + ")" : description);
            doc.put("amountCents", cents);
            doc.put("type", type);
            doc.put("paymentMethod", payment);
            Docs.put(doc, "categoryId", categoryId);
            Docs.put(doc, "note", note);
            doc.put("installments", installments);
            doc.put("installmentIndex", i + 1);
            Docs.put(doc, "installmentGroup", group);
            doc.put("createdAt", Validation.now());
            doc.put("updatedAt", Validation.now());
            String id = Validation.newId();
            store.put(COLLECTION, id, doc);
            doc.put("id", id);
            created.add(doc);
        }
        return created;
    }

    public Map<String, Object> update(String ownerId, String id, TxInput input) {
        Map<String, Object> existing = owned(ownerId, id);
        String date = Validation.date(input.date(), "date");
        String description = Validation.text(input.description(), "description", 120);
        long amount = Validation.positiveCents(input.amountCents(), "amountCents");
        String type = Validation.oneOf(input.type(), Validation.TX_TYPES, "type");
        String payment = input.paymentMethod() == null || input.paymentMethod().isBlank()
                ? Docs.str(existing, "paymentMethod", "pix")
                : Validation.oneOf(input.paymentMethod(), Validation.PAYMENT_METHODS, "paymentMethod");
        String categoryId = validateCategory(ownerId, input.categoryId());
        String note = Validation.optionalText(input.note(), 300);

        Map<String, Object> doc = new LinkedHashMap<>(existing);
        doc.remove("id");
        doc.put("date", date);
        doc.put("description", description);
        doc.put("amountCents", amount);
        doc.put("type", type);
        doc.put("paymentMethod", payment);
        Docs.put(doc, "categoryId", categoryId);
        doc.remove("note");
        Docs.put(doc, "note", note);
        doc.put("updatedAt", Validation.now());
        store.put(COLLECTION, id, doc);
        doc.put("id", id);
        return doc;
    }

    public void delete(String ownerId, String id) {
        Map<String, Object> doc = owned(ownerId, id);
        doc.remove("id");
        doc.put("deletedAt", Validation.now());
        store.put(TRASH, id, doc);
        store.delete(COLLECTION, id);
    }

    /** Desfazer exato: devolve o mesmo id, com parcelas e grupo originais. */
    public Map<String, Object> restore(String ownerId, String id) {
        Map<String, Object> doc = store.get(TRASH, id)
                .orElseThrow(() -> ApiException.notFound("Transação apagada não encontrada."));
        Validation.ownerMatches(doc, ownerId);
        if (store.get(COLLECTION, id).isPresent()) {
            throw ApiException.conflict("already_exists", "Transação já está ativa.");
        }
        doc.remove("id");
        doc.remove("deletedAt");
        store.put(COLLECTION, id, doc);
        store.delete(TRASH, id);
        doc.put("id", id);
        return doc;
    }

    public int deleteMany(String ownerId, List<String> ids) {
        for (String id : ids) delete(ownerId, id);
        return ids.size();
    }

    public int restoreMany(String ownerId, List<String> ids) {
        int affected = 0;
        for (String id : ids) {
            restore(ownerId, id);
            affected++;
        }
        return affected;
    }

    public int setCategoryMany(String ownerId, List<String> ids, String categoryId) {
        String category = validateCategory(ownerId, categoryId);
        int affected = 0;
        for (String id : ids) {
            Map<String, Object> doc = owned(ownerId, id);
            doc.remove("id");
            Docs.put(doc, "categoryId", category);
            doc.put("updatedAt", Validation.now());
            store.put(COLLECTION, id, doc);
            affected++;
        }
        return affected;
    }

    private Map<String, Object> owned(String ownerId, String id) {
        Map<String, Object> doc = store.get(COLLECTION, id)
                .orElseThrow(() -> ApiException.notFound("Transação não encontrada."));
        Validation.ownerMatches(doc, ownerId);
        return doc;
    }

    private String validateCategory(String ownerId, String categoryId) {
        if (categoryId == null || categoryId.isBlank()) return null;
        categories.get(ownerId, categoryId);
        return categoryId;
    }

    public Map<String, Object> summary(String ownerId, String month) {
        String safeMonth = Validation.month(month);
        List<Map<String, Object>> docs = list(ownerId, safeMonth, null, null);
        long income = 0;
        long expense = 0;
        Map<String, Long> byCategory = new LinkedHashMap<>();
        for (Map<String, Object> doc : docs) {
            long amount = Docs.lng(doc, "amountCents");
            if ("income".equals(Docs.str(doc, "type"))) {
                income += amount;
            } else {
                expense += amount;
                String key = Docs.str(doc, "categoryId", "");
                byCategory.merge(key, amount, Long::sum);
            }
        }
        Map<String, Map<String, Object>> categoryIndex = new LinkedHashMap<>();
        for (Map<String, Object> category : categories.list(ownerId)) {
            categoryIndex.put(Docs.str(category, "id"), category);
        }
        List<Map<String, Object>> breakdown = new ArrayList<>();
        byCategory.forEach((categoryId, cents) -> {
            Map<String, Object> category = categoryIndex.get(categoryId);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("categoryId", categoryId.isBlank() ? null : categoryId);
            row.put("name", category == null ? "Sem categoria" : Docs.str(category, "name", "Sem categoria"));
            row.put("color", category == null ? "#64748b" : Docs.str(category, "color", "#64748b"));
            row.put("expenseCents", cents);
            breakdown.add(row);
        });
        breakdown.sort((a, b) -> Long.compare((Long) b.get("expenseCents"), (Long) a.get("expenseCents")));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("month", safeMonth);
        out.put("incomeCents", income);
        out.put("expenseCents", expense);
        out.put("balanceCents", income - expense);
        out.put("byCategory", breakdown);
        return out;
    }
}
