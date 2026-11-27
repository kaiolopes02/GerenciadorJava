package com.minhasfinancas.store;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Store em memória, usado por testes, E2E e medições de carga.
 * Nunca selecionado no perfil de produção.
 */
@Component
@ConditionalOnProperty(name = "app.store", havingValue = "memory")
public class InMemoryStore implements Store {

    private final Map<String, Map<String, Map<String, Object>>> collections = new ConcurrentHashMap<>();

    private Map<String, Map<String, Object>> collection(String name) {
        return collections.computeIfAbsent(name, k -> new ConcurrentHashMap<>());
    }

    @Override
    public Optional<Map<String, Object>> get(String collection, String id) {
        Map<String, Object> found = collection(collection).get(id);
        return found == null ? Optional.empty() : Optional.of(new HashMap<>(found));
    }

    @Override
    public void put(String collection, String id, Map<String, Object> data) {
        Map<String, Object> copy = new HashMap<>(data);
        copy.remove("id");
        collection(collection).put(id, copy);
    }

    @Override
    public void delete(String collection, String id) {
        collection(collection).remove(id);
    }

    @Override
    public List<Map<String, Object>> query(String collection,
                                           Map<String, Object> equals,
                                           String rangeField,
                                           Object rangeFrom,
                                           Object rangeTo,
                                           String orderBy,
                                           boolean descending,
                                           Integer limit) {
        List<Map<String, Object>> matched = new ArrayList<>();
        for (Map.Entry<String, Map<String, Object>> entry : collection(collection).entrySet()) {
            Map<String, Object> doc = entry.getValue();
            if (!matches(doc, equals)) continue;
            if (rangeField != null && !inRange(doc.get(rangeField), rangeFrom, rangeTo)) continue;
            Map<String, Object> copy = new HashMap<>(doc);
            copy.put("id", entry.getKey());
            matched.add(copy);
        }
        if (orderBy != null) {
            Comparator<Map<String, Object>> comparator = Comparator.comparing(
                    d -> d.get(orderBy), InMemoryStore::compareValues);
            if (descending) comparator = comparator.reversed();
            matched.sort(comparator);
        }
        if (limit != null && matched.size() > limit) {
            return new ArrayList<>(matched.subList(0, limit));
        }
        return matched;
    }

    private static boolean matches(Map<String, Object> doc, Map<String, Object> equals) {
        for (Map.Entry<String, Object> e : new LinkedHashMap<>(equals).entrySet()) {
            Object actual = doc.get(e.getKey());
            if (actual == null || !actual.toString().equals(String.valueOf(e.getValue()))) return false;
        }
        return true;
    }

    private static boolean inRange(Object value, Object from, Object to) {
        if (value == null) return false;
        if (from != null && compareValues(value, from) < 0) return false;
        if (to != null && compareValues(value, to) > 0) return false;
        return true;
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private static int compareValues(Object a, Object b) {
        if (a == null && b == null) return 0;
        if (a == null) return -1;
        if (b == null) return 1;
        if (a instanceof Number && b instanceof Number) {
            return Long.compare(((Number) a).longValue(), ((Number) b).longValue());
        }
        if (a instanceof Comparable && a.getClass().isInstance(b)) {
            return ((Comparable) a).compareTo(b);
        }
        return a.toString().compareTo(b.toString());
    }
}
