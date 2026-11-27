package com.minhasfinancas.store;

import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;

@Component
@ConditionalOnProperty(name = "app.store", havingValue = "firestore", matchIfMissing = true)
public class FirestoreStore implements Store {

    private final Firestore db;

    public FirestoreStore(Firestore db) {
        this.db = db;
    }

    @Override
    public Optional<Map<String, Object>> get(String collection, String id) {
        try {
            DocumentSnapshot snapshot = db.collection(collection).document(id).get().get();
            if (!snapshot.exists()) return Optional.empty();
            Map<String, Object> data = new HashMap<>(snapshot.getData());
            data.put("id", snapshot.getId());
            return Optional.of(data);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        }
    }

    @Override
    public void put(String collection, String id, Map<String, Object> data) {
        try {
            db.collection(collection).document(id).set(data).get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        }
    }

    @Override
    public void delete(String collection, String id) {
        try {
            db.collection(collection).document(id).delete().get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        }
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
        try {
            Query q = db.collection(collection);
            for (Map.Entry<String, Object> e : new LinkedHashMap<>(equals).entrySet()) {
                q = q.whereEqualTo(e.getKey(), e.getValue());
            }
            if (rangeField != null) {
                if (rangeFrom != null) q = q.whereGreaterThanOrEqualTo(rangeField, rangeFrom);
                if (rangeTo != null) q = q.whereLessThanOrEqualTo(rangeField, rangeTo);
            }
            if (orderBy != null) {
                q = q.orderBy(orderBy, descending ? Query.Direction.DESCENDING : Query.Direction.ASCENDING);
            }
            if (limit != null) q = q.limit(limit);
            List<Map<String, Object>> out = new ArrayList<>();
            for (QueryDocumentSnapshot doc : q.get().get().getDocuments()) {
                Map<String, Object> data = new HashMap<>(doc.getData());
                data.put("id", doc.getId());
                out.add(data);
            }
            return out;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        }
    }
}
