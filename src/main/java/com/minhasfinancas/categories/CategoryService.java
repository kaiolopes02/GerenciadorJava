package com.minhasfinancas.categories;

import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.api.Validation;
import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class CategoryService {

    private static final String COLLECTION = "categories";

    private static final List<String[]> DEFAULTS = List.of(
            new String[]{"Moradia", "#ef4444", "expense"},
            new String[]{"Alimentação", "#f97316", "expense"},
            new String[]{"Transporte", "#eab308", "expense"},
            new String[]{"Saúde", "#22c55e", "expense"},
            new String[]{"Lazer", "#06b6d4", "expense"},
            new String[]{"Educação", "#6366f1", "expense"},
            new String[]{"Outros", "#64748b", "expense"},
            new String[]{"Salário", "#10b981", "income"},
            new String[]{"Freelance", "#0ea5e9", "income"},
            new String[]{"Investimentos", "#8b5cf6", "income"}
    );

    private final Store store;

    public CategoryService(Store store) {
        this.store = store;
    }

    public void seed(String ownerId) {
        for (String[] seed : DEFAULTS) {
            Map<String, Object> doc = new LinkedHashMap<>();
            doc.put("ownerId", ownerId);
            doc.put("name", seed[0]);
            doc.put("color", seed[1]);
            doc.put("kind", seed[2]);
            doc.put("createdAt", Validation.now());
            store.put(COLLECTION, Validation.newId(), doc);
        }
    }

    public List<Map<String, Object>> list(String ownerId) {
        return store.query(COLLECTION, Map.of("ownerId", ownerId), null, null, null, "name", false, null);
    }

    public Map<String, Object> create(String ownerId, String name, String color, String kind) {
        String safeName = Validation.text(name, "name", 60);
        String safeColor = color == null || color.isBlank() ? "#64748b" : color.trim();
        if (!safeColor.matches("^#[0-9a-fA-F]{6}$")) {
            throw ApiException.badRequest("color deve estar no formato #rrggbb.");
        }
        String safeKind = Validation.oneOf(kind == null ? "expense" : kind, SetHolder.KINDS, "kind");
        String id = Validation.newId();
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("ownerId", ownerId);
        doc.put("name", safeName);
        doc.put("color", safeColor);
        doc.put("kind", safeKind);
        doc.put("createdAt", Validation.now());
        store.put(COLLECTION, id, doc);
        doc.put("id", id);
        return doc;
    }

    public void delete(String ownerId, String id) {
        Map<String, Object> doc = store.get(COLLECTION, id)
                .orElseThrow(() -> ApiException.notFound("Categoria não encontrada."));
        Validation.ownerMatches(doc, ownerId);
        store.delete(COLLECTION, id);
    }

    public Map<String, Object> get(String ownerId, String id) {
        Map<String, Object> doc = store.get(COLLECTION, id)
                .orElseThrow(() -> ApiException.notFound("Categoria não encontrada."));
        Validation.ownerMatches(doc, ownerId);
        return doc;
    }

    public List<Map<String, Object>> resolveNames(String ownerId) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> doc : list(ownerId)) {
            out.add(Map.of(
                    "id", Docs.str(doc, "id"),
                    "name", Docs.str(doc, "name", "Sem categoria"),
                    "color", Docs.str(doc, "color", "#64748b"),
                    "kind", Docs.str(doc, "kind", "expense")));
        }
        return out;
    }

    private static final class SetHolder {
        private static final java.util.Set<String> KINDS = java.util.Set.of("income", "expense", "both");
    }
}
