package com.minhasfinancas.api;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

public final class Validation {

    public static final Set<String> PAYMENT_METHODS =
            Set.of("pix", "credit", "debit", "boleto", "cash");
    public static final Set<String> TX_TYPES = Set.of("income", "expense");
    public static final Set<String> DEBT_KINDS = Set.of("payable", "receivable");

    private static final Pattern MONTH = Pattern.compile("^\\d{4}-\\d{2}$");

    private Validation() {}

    public static String text(String value, String field, int max) {
        if (value == null || value.isBlank()) throw ApiException.badRequest(field + " é obrigatório.");
        String trimmed = value.trim();
        if (trimmed.length() > max) throw ApiException.badRequest(field + " excede " + max + " caracteres.");
        return trimmed;
    }

    public static String optionalText(String value, int max) {
        if (value == null) return null;
        String trimmed = value.trim();
        if (trimmed.isEmpty()) return null;
        if (trimmed.length() > max) throw ApiException.badRequest("Texto excede " + max + " caracteres.");
        return trimmed;
    }

    public static long positiveCents(Long value, String field) {
        if (value == null) throw ApiException.badRequest(field + " é obrigatório.");
        if (value <= 0) throw ApiException.badRequest(field + " deve ser maior que zero.");
        if (value > 9_999_999_999L) throw ApiException.badRequest(field + " acima do limite.");
        return value;
    }

    public static long nonNegativeCents(Long value, String field) {
        if (value == null) throw ApiException.badRequest(field + " é obrigatório.");
        if (value < 0) throw ApiException.badRequest(field + " não pode ser negativo.");
        if (value > 9_999_999_999L) throw ApiException.badRequest(field + " acima do limite.");
        return value;
    }

    public static String date(String value, String field) {
        if (value == null) throw ApiException.badRequest(field + " é obrigatório.");
        try {
            LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            throw ApiException.badRequest(field + " deve estar no formato yyyy-MM-dd.");
        }
        return value;
    }

    public static String optionalDate(String value, String field) {
        return value == null || value.isBlank() ? null : date(value, field);
    }

    public static String month(String value) {
        String month = value == null || value.isBlank() ? YearMonth.now().toString() : value;
        if (!MONTH.matcher(month).matches()) throw ApiException.badRequest("month deve estar no formato yyyy-MM.");
        try {
            YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw ApiException.badRequest("month inválido.");
        }
        return month;
    }

    public static <T> T oneOf(String value, Set<String> allowed, String field) {
        if (value == null) throw ApiException.badRequest(field + " é obrigatório.");
        String normalized = value.toLowerCase(Locale.ROOT);
        if (!allowed.contains(normalized)) {
            throw ApiException.badRequest(field + " inválido. Use: " + String.join(", ", allowed) + ".");
        }
        return (T) normalized;
    }

    public static String newId() {
        return UUID.randomUUID().toString();
    }

    public static String now() {
        return Instant.now().toString();
    }

    public static String monthStart(String month) {
        return month + "-01";
    }

    public static String monthEnd(String month) {
        return YearMonth.parse(month).atEndOfMonth().toString();
    }

    public static void ownerMatches(Map<String, Object> doc, String ownerId) {
        Object owner = doc.get("ownerId");
        if (owner == null || !owner.equals(ownerId)) throw ApiException.notFound("Registro não encontrado.");
    }
}
