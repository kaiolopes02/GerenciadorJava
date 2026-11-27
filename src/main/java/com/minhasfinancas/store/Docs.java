package com.minhasfinancas.store;

import java.util.Map;

public final class Docs {

    private Docs() {}

    public static String str(Map<String, Object> doc, String key) {
        Object v = doc.get(key);
        return v == null ? null : v.toString();
    }

    public static String str(Map<String, Object> doc, String key, String fallback) {
        String v = str(doc, key);
        return v == null ? fallback : v;
    }

    public static long lng(Map<String, Object> doc, String key) {
        Object v = doc.get(key);
        if (v instanceof Number n) return n.longValue();
        if (v instanceof String s && !s.isBlank()) return Long.parseLong(s);
        return 0L;
    }

    public static boolean bool(Map<String, Object> doc, String key) {
        Object v = doc.get(key);
        return v instanceof Boolean b && b;
    }

    /** Firestore recusa null; então só grava quando há valor. */
    public static void put(Map<String, Object> doc, String key, Object value) {
        if (value != null) doc.put(key, value);
    }
}
