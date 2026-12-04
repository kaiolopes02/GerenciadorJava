package com.minhasfinancas.backup;

import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.api.Validation;
import com.minhasfinancas.categories.CategoryService;
import com.minhasfinancas.store.Docs;
import com.minhasfinancas.store.Store;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class BackupService {

    private static final List<String> COLLECTIONS = List.of(
            "transactions", "categories", "goals", "goalDeposits", "debts", "debtPayments");
    private static final int MAX_IMPORT_ITEMS = 20_000;
    private static final Set<String> CATEGORY_KINDS = Set.of("income", "expense", "both");
    private static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    static {
        // XLSX parts are small; reject zip-bomb shaped uploads before the DOM is built.
        ZipSecureFile.setMaxEntrySize(4L * 1024 * 1024);
        ZipSecureFile.setMaxTextSize(4L * 1024 * 1024);
    }

    private final Store store;
    private final CategoryService categories;

    public BackupService(Store store, CategoryService categories) {
        this.store = store;
        this.categories = categories;
    }

    public Map<String, Object> exportJson(String ownerId) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("version", 1);
        out.put("exportedAt", Instant.now().toString());
        store.get("users", ownerId).ifPresent(user -> {
            Map<String, Object> profile = new LinkedHashMap<>();
            for (String key : List.of("kind", "email", "name", "picture", "createdAt",
                    "termsVersion", "privacyVersion", "consentAt")) {
                profile.put(key, user.get(key));
            }
            profile.values().removeIf(java.util.Objects::isNull);
            out.put("profile", profile);
        });
        for (String collection : COLLECTIONS) {
            List<Map<String, Object>> docs = new ArrayList<>();
            for (Map<String, Object> doc : store.query(collection, Map.of("ownerId", ownerId),
                    null, null, null, null, false, null)) {
                Map<String, Object> copy = new LinkedHashMap<>(doc);
                copy.remove("ownerId");
                docs.add(copy);
            }
            out.put(collection, docs);
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> importJson(String ownerId, Map<String, Object> body) {
        int total = 0;
        for (String collection : COLLECTIONS) {
            Object items = body.get(collection);
            if (items instanceof List<?> list) total += list.size();
        }
        if (total > MAX_IMPORT_ITEMS) throw ApiException.badRequest("Backup grande demais para importar.");

        Map<String, Integer> imported = new LinkedHashMap<>();
        Map<String, Integer> skipped = new LinkedHashMap<>();
        // Categorias primeiro: transações referenciam categoryId.
        for (String collection : List.of("categories", "transactions", "goals", "goalDeposits", "debts", "debtPayments")) {
            int in = 0;
            int skip = 0;
            Object raw = body.get(collection);
            if (!(raw instanceof List<?> list)) {
                imported.put(collection, 0);
                skipped.put(collection, 0);
                continue;
            }
            for (Object item : list) {
                if (!(item instanceof Map<?, ?> map)) continue;
                Map<String, Object> rawDoc = (Map<String, Object>) map;
                Map<String, Object> doc = sanitize(collection, rawDoc);
                String id = Docs.str(rawDoc, "id");
                doc.put("ownerId", ownerId);
                Map<String, Object> existing = id == null || id.isBlank()
                        ? null : store.get(collection, id).orElse(null);
                if (existing != null) {
                    if (ownerId.equals(Docs.str(existing, "ownerId"))) {
                        skip++;
                        continue;
                    }
                    // Id de outro dono nunca é sobrescrito: importa como documento novo.
                    id = Validation.newId();
                }
                store.put(collection, id == null || id.isBlank() ? Validation.newId() : id, doc);
                in++;
            }
            imported.put(collection, in);
            skipped.put(collection, skip);
        }
        return Map.of("imported", imported, "skipped", skipped);
    }

    /**
     * Import não é mass assignment: só os campos conhecidos entram, já validados.
     * Sem isso, um backup hostil grava amountCents="abc" e quebra a listagem depois.
     */
    private static Map<String, Object> sanitize(String collection, Map<String, Object> raw) {
        Map<String, Object> doc = new LinkedHashMap<>();
        switch (collection) {
            case "transactions" -> {
                doc.put("date", Validation.date(Docs.str(raw, "date"), "date"));
                doc.put("description", Validation.text(Docs.str(raw, "description"), "description", 120));
                doc.put("amountCents", Validation.positiveCents(cents(raw, "amountCents"), "amountCents"));
                doc.put("type", Validation.oneOf(Docs.str(raw, "type"), Validation.TX_TYPES, "type"));
                Docs.put(doc, "paymentMethod", optionalOneOf(Docs.str(raw, "paymentMethod"),
                        Validation.PAYMENT_METHODS, "paymentMethod"));
                Docs.put(doc, "categoryId", Validation.optionalText(Docs.str(raw, "categoryId"), 64));
                Docs.put(doc, "note", Validation.optionalText(Docs.str(raw, "note"), 300));
                doc.put("installments", boundedInt(raw, "installments", 1, 48, 1));
                doc.put("installmentIndex", boundedInt(raw, "installmentIndex", 1, 48, 1));
                Docs.put(doc, "installmentGroup", Validation.optionalText(Docs.str(raw, "installmentGroup"), 64));
            }
            case "categories" -> {
                doc.put("name", Validation.text(Docs.str(raw, "name"), "name", 60));
                String color = Docs.str(raw, "color", "#64748b");
                if (!color.matches("^#[0-9a-fA-F]{6}$")) {
                    throw ApiException.badRequest("color deve estar no formato #rrggbb.");
                }
                doc.put("color", color);
                doc.put("kind", Validation.oneOf(Docs.str(raw, "kind", "expense"), CATEGORY_KINDS, "kind"));
            }
            case "goals" -> {
                doc.put("name", Validation.text(Docs.str(raw, "name"), "name", 80));
                doc.put("targetCents", Validation.positiveCents(cents(raw, "targetCents"), "targetCents"));
                Docs.put(doc, "deadline", Validation.optionalDate(Docs.str(raw, "deadline"), "deadline"));
            }
            case "goalDeposits" -> {
                doc.put("goalId", Validation.text(Docs.str(raw, "goalId"), "goalId", 64));
                doc.put("amountCents", Validation.positiveCents(cents(raw, "amountCents"), "amountCents"));
                doc.put("date", Validation.date(Docs.str(raw, "date"), "date"));
                Docs.put(doc, "note", Validation.optionalText(Docs.str(raw, "note"), 200));
            }
            case "debts" -> {
                doc.put("name", Validation.text(Docs.str(raw, "name"), "name", 80));
                doc.put("kind", Validation.oneOf(Docs.str(raw, "kind"), Validation.DEBT_KINDS, "kind"));
                doc.put("totalCents", Validation.positiveCents(cents(raw, "totalCents"), "totalCents"));
                Docs.put(doc, "dueDate", Validation.optionalDate(Docs.str(raw, "dueDate"), "dueDate"));
            }
            case "debtPayments" -> {
                doc.put("debtId", Validation.text(Docs.str(raw, "debtId"), "debtId", 64));
                doc.put("amountCents", Validation.positiveCents(cents(raw, "amountCents"), "amountCents"));
                doc.put("date", Validation.date(Docs.str(raw, "date"), "date"));
                Docs.put(doc, "note", Validation.optionalText(Docs.str(raw, "note"), 200));
            }
            default -> throw ApiException.badRequest("Coleção desconhecida no backup.");
        }
        doc.put("createdAt", Validation.now());
        return doc;
    }

    private static String optionalOneOf(String value, Set<String> allowed, String field) {
        return value == null || value.isBlank() ? null : Validation.oneOf(value, allowed, field);
    }

    private static Long cents(Map<String, Object> raw, String key) {
        Object value = raw.get(key);
        if (value instanceof Number number) return number.longValue();
        if (value instanceof String text) {
            try {
                return Long.parseLong(text.trim());
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    private static int boundedInt(Map<String, Object> raw, String key, int min, int max, int fallback) {
        Object value = raw.get(key);
        if (value == null) return fallback;
        long number;
        if (value instanceof Number n) {
            number = n.longValue();
        } else {
            try {
                number = Long.parseLong(value.toString().trim());
            } catch (NumberFormatException e) {
                throw ApiException.badRequest(key + " inválido.");
            }
        }
        if (number < min || number > max) throw ApiException.badRequest(key + " fora do intervalo.");
        return (int) number;
    }

    public Map<String, Object> importTransactions(String ownerId, List<Map<String, Object>> items, String mode) {
        if (items == null) throw ApiException.badRequest("transactions é obrigatório.");
        if (items.size() > MAX_IMPORT_ITEMS) throw ApiException.badRequest("Lista grande demais.");
        Map<String, String> categoryByName = new LinkedHashMap<>();
        for (Map<String, Object> category : categories.list(ownerId)) {
            categoryByName.put(Docs.str(category, "name", "").toLowerCase(Locale.ROOT), Docs.str(category, "id"));
        }
        int imported = 0;
        int skipped = 0;
        Set<String> seen = new HashSet<>();
        for (Map<String, Object> item : items) {
            String date = Validation.date(Docs.str(item, "date"), "date");
            String description = Validation.text(Docs.str(item, "description"), "description", 120);
            long amount = Validation.positiveCents(
                    item.get("amountCents") instanceof Number n ? n.longValue() : null, "amountCents");
            String type = Validation.oneOf(Docs.str(item, "type", "expense"), Validation.TX_TYPES, "type");
            String payment = normalizePayment(Docs.str(item, "paymentMethod"));
            String categoryName = Docs.str(item, "categoryName");
            String categoryId = Docs.str(item, "categoryId");
            if (categoryName != null && !categoryName.isBlank()) {
                categoryId = categoryByName.computeIfAbsent(categoryName.toLowerCase(Locale.ROOT), key -> {
                    Map<String, Object> created = categories.create(ownerId, categoryName, "#64748b",
                            "income".equals(type) ? "income" : "expense");
                    return Docs.str(created, "id");
                });
            }
            String dedupe = date + "|" + description + "|" + amount + "|" + type;
            if (!seen.add(dedupe)) {
                skipped++;
                continue;
            }
            Map<String, Object> doc = new LinkedHashMap<>();
            doc.put("ownerId", ownerId);
            doc.put("date", date);
            doc.put("description", description);
            doc.put("amountCents", amount);
            doc.put("type", type);
            doc.put("paymentMethod", payment);
            Docs.put(doc, "categoryId", categoryId);
            doc.put("installments", 1);
            doc.put("installmentIndex", 1);
            doc.put("createdAt", Validation.now());
            doc.put("updatedAt", Validation.now());
            store.put("transactions", Validation.newId(), doc);
            imported++;
        }
        return Map.of("imported", imported, "skipped", skipped, "mode", mode == null ? "merge" : mode);
    }

    public byte[] exportExcel(String ownerId, String month) {
        List<Map<String, Object>> txs = month == null || month.isBlank()
                ? store.query("transactions", Map.of("ownerId", ownerId), null, null, null, "date", true, null)
                : store.query("transactions", Map.of("ownerId", ownerId),
                "date", Validation.monthStart(Validation.month(month)), Validation.monthEnd(Validation.month(month)),
                "date", true, null);
        Map<String, String> names = new LinkedHashMap<>();
        for (Map<String, Object> category : categories.list(ownerId)) {
            names.put(Docs.str(category, "id"), Docs.str(category, "name", ""));
        }
        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Transações");
            String[] headers = {"Data", "Descrição", "Categoria", "Tipo", "Forma de pagamento", "Valor (R$)", "Parcelas"};
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }
            var currency = workbook.createCellStyle();
            currency.setDataFormat(workbook.createDataFormat().getFormat("R$ #,##0.00"));
            int rowIndex = 1;
            for (Map<String, Object> tx : txs) {
                Row row = sheet.createRow(rowIndex++);
                row.createCell(0).setCellValue(Docs.str(tx, "date", ""));
                row.createCell(1).setCellValue(Docs.str(tx, "description", ""));
                row.createCell(2).setCellValue(names.getOrDefault(Docs.str(tx, "categoryId", ""), ""));
                row.createCell(3).setCellValue("income".equals(Docs.str(tx, "type")) ? "Entrada" : "Saída");
                row.createCell(4).setCellValue(labelPayment(Docs.str(tx, "paymentMethod", "pix")));
                Cell value = row.createCell(5);
                value.setCellValue(Docs.lng(tx, "amountCents") / 100.0);
                value.setCellStyle(currency);
                row.createCell(6).setCellValue(Docs.lng(tx, "installments"));
            }
            for (int i = 0; i < headers.length; i++) sheet.autoSizeColumn(i);
            workbook.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    public Map<String, Object> previewExcel(String ownerId, byte[] bytes) {
        List<Map<String, Object>> items = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        try (Workbook workbook = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row header = sheet.getRow(0);
            if (header == null) throw ApiException.badRequest("Planilha vazia.");
            Map<String, Integer> columns = new LinkedHashMap<>();
            for (Cell cell : header) {
                columns.put(text(cell).toLowerCase(Locale.ROOT), cell.getColumnIndex());
            }
            Integer dateCol = find(columns, "data", "date");
            Integer descCol = find(columns, "descrição", "descricao", "description", "histórico", "historico");
            Integer categoryCol = find(columns, "categoria", "category");
            Integer typeCol = find(columns, "tipo", "type");
            Integer payCol = find(columns, "forma de pagamento", "pagamento", "payment");
            Integer valueCol = find(columns, "valor (r$)", "valor", "value", "amount");
            Integer installmentsCol = find(columns, "parcelas", "installments");
            if (descCol == null || valueCol == null) {
                throw ApiException.badRequest("A planilha precisa das colunas Descrição e Valor.");
            }
            int max = Math.min(sheet.getLastRowNum(), 5000);
            for (int i = 1; i <= max; i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;
                try {
                    String description = text(row.getCell(descCol));
                    if (description.isBlank()) continue;
                    BigDecimal value = amount(row.getCell(valueCol));
                    if (value == null || value.signum() == 0) {
                        warnings.add("Linha " + (i + 1) + ": valor inválido, ignorada.");
                        continue;
                    }
                    String type = typeCol == null ? null : normalizeType(text(row.getCell(typeCol)));
                    if (type == null) type = value.signum() < 0 ? "expense" : "income";
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("date", dateCol == null ? LocalDate.now().toString() : date(row.getCell(dateCol), i + 1, warnings));
                    item.put("description", description);
                    item.put("amountCents", value.abs().movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValue());
                    item.put("type", type);
                    item.put("paymentMethod", payCol == null ? "pix" : normalizePayment(text(row.getCell(payCol))));
                    if (categoryCol != null) item.put("categoryName", text(row.getCell(categoryCol)));
                    if (installmentsCol != null) {
                        String raw = text(row.getCell(installmentsCol));
                        if (!raw.isBlank()) item.put("installments", Integer.parseInt(raw.replaceAll("[^0-9]", "0")));
                    }
                    items.add(item);
                } catch (RuntimeException e) {
                    warnings.add("Linha " + (i + 1) + ": " + e.getMessage());
                }
            }
        } catch (IOException e) {
            throw ApiException.badRequest("Arquivo Excel inválido.");
        }
        return Map.of("items", items, "warnings", warnings);
    }

    private static Integer find(Map<String, Integer> columns, String... names) {
        for (String name : names) {
            Integer index = columns.get(name);
            if (index != null) return index;
        }
        return null;
    }

    private static String text(Cell cell) {
        if (cell == null) return "";
        CellType type = cell.getCellType() == CellType.FORMULA ? cell.getCachedFormulaResultType() : cell.getCellType();
        return switch (type) {
            case STRING -> cell.getStringCellValue().trim();
            case NUMERIC -> BigDecimal.valueOf(cell.getNumericCellValue()).stripTrailingZeros().toPlainString();
            case BOOLEAN -> String.valueOf(cell.getBooleanCellValue());
            default -> "";
        };
    }

    private static BigDecimal amount(Cell cell) {
        if (cell == null) return null;
        CellType type = cell.getCellType() == CellType.FORMULA ? cell.getCachedFormulaResultType() : cell.getCellType();
        if (type == CellType.NUMERIC) return BigDecimal.valueOf(cell.getNumericCellValue());
        String raw = text(cell).replace("R$", "").replace("\u00a0", "").replace(" ", "");
        if (raw.isEmpty()) return null;
        boolean negative = raw.startsWith("-") || raw.startsWith("(");
        raw = raw.replaceAll("[^0-9.,-]", "");
        if (raw.contains(",")) {
            raw = raw.replace(".", "").replace(",", ".");
        }
        try {
            BigDecimal value = new BigDecimal(raw);
            return negative && value.signum() > 0 ? value.negate() : value;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String date(Cell cell, int rowNumber, List<String> warnings) {
        if (cell == null) return LocalDate.now().toString();
        CellType type = cell.getCellType() == CellType.FORMULA ? cell.getCachedFormulaResultType() : cell.getCellType();
        if (type == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
            return cell.getLocalDateTimeCellValue().toLocalDate().toString();
        }
        String raw = text(cell);
        if (raw.matches("\\d{4}-\\d{2}-\\d{2}")) return raw;
        if (raw.matches("\\d{2}/\\d{2}/\\d{4}")) return LocalDate.parse(raw, BR).toString();
        if (raw.matches("\\d{5}")) return DateUtil.getLocalDateTime(Double.parseDouble(raw)).toLocalDate().toString();
        warnings.add("Linha " + rowNumber + ": data inválida, usando hoje.");
        return LocalDate.now().toString();
    }

    private static String normalizeType(String raw) {
        String value = raw.toLowerCase(Locale.ROOT);
        if (value.contains("entrada") || value.contains("receita") || value.contains("income")) return "income";
        if (value.contains("saída") || value.contains("saida") || value.contains("despesa") || value.contains("expense")) return "expense";
        return null;
    }

    private static String normalizePayment(String raw) {
        String value = raw == null ? "" : raw.toLowerCase(Locale.ROOT);
        if (value.contains("credito") || value.contains("crédito")) return "credit";
        if (value.contains("debito") || value.contains("débito")) return "debit";
        if (value.contains("boleto")) return "boleto";
        if (value.contains("dinheiro") || value.contains("cash")) return "cash";
        return "pix";
    }

    private static String labelPayment(String key) {
        return switch (key) {
            case "credit" -> "Crédito";
            case "debit" -> "Débito";
            case "boleto" -> "Boleto";
            case "cash" -> "Dinheiro";
            default -> "PIX";
        };
    }
}
