package com.hackathon.backend.radar.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.exception.InvalidFileException;
import com.hackathon.backend.radar.model.EnergyLogisticsRecord;
import com.hackathon.backend.radar.model.InventoryRecord;
import com.hackathon.backend.radar.model.InvoiceRecord;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class RadarDatasetParser {

    private final ObjectMapper objectMapper;

    public RadarDatasetParser(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public List<InvoiceRecord> parseInvoices(byte[] bytes, String fileName) {
        List<Map<String, String>> rows = parseRows(bytes, fileName);
        List<InvoiceRecord> records = new ArrayList<>();

        for (int i = 0; i < rows.size(); i++) {
            Map<String, String> row = rows.get(i);
            String date = cleanDate(firstNonBlank(row, "date", "fecha"));
            if (date.isEmpty()) {
                continue;
            }
            String shift = normalizeShift(firstNonBlank(row, "shift", "turno"));
            String dayOfWeek = deriveDayOfWeek(date, firstNonBlank(row, "day_of_week", "dia_semana", "day"));
            String plantId = defaultIfBlank(firstNonBlank(row, "plant_id", "planta", "plant"), "Planta Norte");
            String supplier = defaultIfBlank(firstNonBlank(row, "supplier", "proveedor"), "Proveedor General");
            String category = defaultIfBlank(firstNonBlank(row, "category", "categoria"), "Insumos");
            double amount = parseDouble(firstNonBlank(row, "amount_mxn", "monto", "amount", "total"));
            int units = parseInt(firstNonBlank(row, "units_billed", "unidades", "units"), 100);
            double unitCost = parseDouble(firstNonBlank(row, "unit_cost_mxn", "costo_unitario", "unit_cost"));
            if (unitCost <= 0 && units > 0 && amount > 0) {
                unitCost = round2(amount / units);
            }
            String invoiceId = defaultIfBlank(firstNonBlank(row, "invoice_id", "id"), "FAC-" + (i + 1));

            records.add(new InvoiceRecord(
                    invoiceId,
                    date,
                    dayOfWeek,
                    shift,
                    plantId,
                    supplier,
                    category,
                    round2(amount),
                    round2(unitCost),
                    units));
        }

        if (records.isEmpty()) {
            throw new InvalidFileException("No se encontraron registros válidos de facturas en " + fileName);
        }
        return records;
    }

    public List<InventoryRecord> parseInventory(byte[] bytes, String fileName) {
        List<Map<String, String>> rows = parseRows(bytes, fileName);
        List<InventoryRecord> records = new ArrayList<>();

        for (int i = 0; i < rows.size(); i++) {
            Map<String, String> row = rows.get(i);
            String date = cleanDate(firstNonBlank(row, "date", "fecha"));
            if (date.isEmpty()) {
                continue;
            }
            String shift = normalizeShift(firstNonBlank(row, "shift", "turno"));
            String dayOfWeek = deriveDayOfWeek(date, firstNonBlank(row, "day_of_week", "dia_semana", "day"));
            String plantId = defaultIfBlank(firstNonBlank(row, "plant_id", "planta", "plant"), "Planta Norte");
            String sku = defaultIfBlank(firstNonBlank(row, "sku", "codigo"), "SKU-GEN");
            String itemName = defaultIfBlank(firstNonBlank(row, "item_name", "insumo", "producto"), "Insumo Operativo");
            int consumed = parseInt(firstNonBlank(row, "consumed_qty", "consumido", "consumed"), 0);
            int waste = parseInt(firstNonBlank(row, "waste_qty", "merma", "waste"), 0);
            int expected = parseInt(firstNonBlank(row, "expected_qty", "esperado", "expected"), consumed);
            double unitCost = parseDouble(firstNonBlank(row, "unit_cost_mxn", "costo_unitario", "unit_cost"));
            String recordId = defaultIfBlank(firstNonBlank(row, "record_id", "id"), "INV-" + (i + 1));

            records.add(new InventoryRecord(
                    recordId,
                    date,
                    dayOfWeek,
                    shift,
                    plantId,
                    sku,
                    itemName,
                    consumed,
                    waste,
                    expected,
                    round2(unitCost)));
        }

        if (records.isEmpty()) {
            throw new InvalidFileException("No se encontraron registros válidos de inventario en " + fileName);
        }
        return records;
    }

    public List<EnergyLogisticsRecord> parseEnergyLogistics(byte[] bytes, String fileName) {
        List<Map<String, String>> rows = parseRows(bytes, fileName);
        List<EnergyLogisticsRecord> records = new ArrayList<>();

        for (int i = 0; i < rows.size(); i++) {
            Map<String, String> row = rows.get(i);
            String date = cleanDate(firstNonBlank(row, "date", "fecha"));
            if (date.isEmpty()) {
                continue;
            }
            String shift = normalizeShift(firstNonBlank(row, "shift", "turno"));
            String dayOfWeek = deriveDayOfWeek(date, firstNonBlank(row, "day_of_week", "dia_semana", "day"));
            String plantId = defaultIfBlank(firstNonBlank(row, "plant_id", "planta", "plant"), "Planta Norte");
            double kwh = parseDouble(firstNonBlank(row, "kwh_consumed", "kwh", "energia_kwh"));
            int deliveries = parseInt(firstNonBlank(row, "deliveries_completed", "entregas", "deliveries"), 0);
            int idleMinutes = parseInt(firstNonBlank(row, "idle_minutes", "minutos_ociosos", "idle"), 0);
            String routeZone = defaultIfBlank(firstNonBlank(row, "route_zone", "zona", "route"), "General");
            double fuelLiters = parseDouble(firstNonBlank(row, "fuel_liters", "combustible", "fuel"));
            String logId = defaultIfBlank(firstNonBlank(row, "log_id", "id"), "ENE-" + (i + 1));

            records.add(new EnergyLogisticsRecord(
                    logId,
                    date,
                    dayOfWeek,
                    shift,
                    plantId,
                    round2(kwh),
                    deliveries,
                    idleMinutes,
                    routeZone,
                    round2(fuelLiters)));
        }

        if (records.isEmpty()) {
            throw new InvalidFileException("No se encontraron registros válidos de energía/logística en " + fileName);
        }
        return records;
    }

    private List<Map<String, String>> parseRows(byte[] bytes, String fileName) {
        if (bytes == null || bytes.length == 0) {
            throw new InvalidFileException("El archivo " + fileName + " está vacío.");
        }
        String text = new String(bytes, StandardCharsets.UTF_8).replace("\uFEFF", "").trim();
        if (text.isEmpty()) {
            throw new InvalidFileException("El archivo " + fileName + " no contiene datos.");
        }

        if (text.startsWith("[") || text.startsWith("{")) {
            return parseJsonRows(text, fileName);
        }
        return parseCsvRows(text);
    }

    private List<Map<String, String>> parseJsonRows(String text, String fileName) {
        try {
            JsonNode root = objectMapper.readTree(text);
            List<JsonNode> nodes = new ArrayList<>();
            if (root.isArray()) {
                root.forEach(nodes::add);
            } else if (root.isObject() && root.has("records") && root.get("records").isArray()) {
                root.get("records").forEach(nodes::add);
            } else if (root.isObject()) {
                nodes.add(root);
            }

            List<Map<String, String>> rows = new ArrayList<>();
            for (JsonNode node : nodes) {
                if (!node.isObject()) {
                    continue;
                }
                Map<String, Object> rawMap = objectMapper.convertValue(node, new TypeReference<>() {});
                Map<String, String> normalized = new LinkedHashMap<>();
                for (Map.Entry<String, Object> entry : rawMap.entrySet()) {
                    String k = entry.getKey() != null ? entry.getKey().trim().toLowerCase(Locale.ROOT) : "";
                    String v = entry.getValue() != null ? String.valueOf(entry.getValue()).trim() : "";
                    if (!k.isEmpty()) {
                        normalized.put(k, v);
                    }
                }
                rows.add(normalized);
            }
            return rows;
        } catch (IOException ex) {
            // Intenta NDJSON (una línea JSON por registro)
            List<Map<String, String>> ndjsonRows = parseNdjsonRows(text);
            if (!ndjsonRows.isEmpty()) {
                return ndjsonRows;
            }
            throw new InvalidFileException("JSON inválido en el archivo " + fileName + ": " + ex.getMessage());
        }
    }

    private List<Map<String, String>> parseNdjsonRows(String text) {
        List<Map<String, String>> rows = new ArrayList<>();
        String[] lines = text.split("\\r?\\n");
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            try {
                Map<String, Object> raw = objectMapper.readValue(trimmed, new TypeReference<>() {});
                Map<String, String> normalized = new LinkedHashMap<>();
                for (Map.Entry<String, Object> entry : raw.entrySet()) {
                    if (entry.getKey() != null && entry.getValue() != null) {
                        normalized.put(entry.getKey().trim().toLowerCase(Locale.ROOT), String.valueOf(entry.getValue()).trim());
                    }
                }
                rows.add(normalized);
            } catch (IOException ignored) {
                return List.of();
            }
        }
        return rows;
    }

    private List<Map<String, String>> parseCsvRows(String text) {
        List<String> lines = splitCsvLines(text);
        if (lines.size() < 2) {
            return List.of();
        }
        List<String> headers = parseCsvLine(lines.get(0)).stream()
                .map(h -> h.trim().toLowerCase(Locale.ROOT))
                .toList();

        List<Map<String, String>> rows = new ArrayList<>();
        for (int i = 1; i < lines.size(); i++) {
            String line = lines.get(i).trim();
            if (line.isEmpty()) {
                continue;
            }
            List<String> values = parseCsvLine(line);
            Map<String, String> row = new LinkedHashMap<>();
            for (int c = 0; c < headers.size(); c++) {
                String header = headers.get(c);
                String val = c < values.size() ? values.get(c).trim() : "";
                if (!header.isEmpty()) {
                    row.put(header, val);
                }
            }
            rows.add(row);
        }
        return rows;
    }

    private List<String> splitCsvLines(String text) {
        List<String> result = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (ch == '"') {
                inQuotes = !inQuotes;
                current.append(ch);
            } else if ((ch == '\n' || ch == '\r') && !inQuotes) {
                if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') {
                    i++;
                }
                if (!current.isEmpty()) {
                    result.add(current.toString());
                    current.setLength(0);
                }
            } else {
                current.append(ch);
            }
        }
        if (!current.isEmpty()) {
            result.add(current.toString());
        }
        return result;
    }

    private List<String> parseCsvLine(String line) {
        List<String> values = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (ch == '"') {
                if (inQuotes && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    current.append('"');
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch == ',' && !inQuotes) {
                values.add(current.toString());
                current.setLength(0);
            } else {
                current.append(ch);
            }
        }
        values.add(current.toString());
        return values;
    }

    public static String normalizeShift(String rawShift) {
        if (rawShift == null || rawShift.isBlank()) {
            return "Matutino";
        }
        String lower = rawShift.trim().toLowerCase(Locale.ROOT);
        if (lower.contains("noc") || lower.contains("night")) {
            return "Nocturno";
        }
        if (lower.contains("vesp") || lower.contains("tarde") || lower.contains("evening")) {
            return "Vespertino";
        }
        return "Matutino";
    }

    public static String deriveDayOfWeek(String dateStr, String explicitDay) {
        if (explicitDay != null && !explicitDay.isBlank()) {
            return normalizeDayName(explicitDay.trim());
        }
        try {
            LocalDate date = LocalDate.parse(dateStr.substring(0, 10));
            return mapDayOfWeek(date.getDayOfWeek());
        } catch (Exception ignored) {
            return "Desconocido";
        }
    }

    private static String normalizeDayName(String day) {
        String lower = day.toLowerCase(Locale.ROOT);
        if (lower.startsWith("lun") || lower.startsWith("mon")) return "Lunes";
        if (lower.startsWith("mar") || lower.startsWith("tue")) return "Martes";
        if (lower.startsWith("mie") || lower.startsWith("mié") || lower.startsWith("wed")) return "Miercoles";
        if (lower.startsWith("jue") || lower.startsWith("thu")) return "Jueves";
        if (lower.startsWith("vie") || lower.startsWith("fri")) return "Viernes";
        if (lower.startsWith("sab") || lower.startsWith("sáb") || lower.startsWith("sat")) return "Sabado";
        if (lower.startsWith("dom") || lower.startsWith("sun")) return "Domingo";
        return day;
    }

    private static String mapDayOfWeek(DayOfWeek dow) {
        return switch (dow) {
            case MONDAY -> "Lunes";
            case TUESDAY -> "Martes";
            case WEDNESDAY -> "Miercoles";
            case THURSDAY -> "Jueves";
            case FRIDAY -> "Viernes";
            case SATURDAY -> "Sabado";
            case SUNDAY -> "Domingo";
        };
    }

    private static String cleanDate(String rawDate) {
        if (rawDate == null || rawDate.isBlank()) {
            return "";
        }
        String trimmed = rawDate.trim();
        return trimmed.length() >= 10 ? trimmed.substring(0, 10) : trimmed;
    }

    private static String firstNonBlank(Map<String, String> row, String... keys) {
        for (String key : keys) {
            String val = row.get(key);
            if (val != null && !val.isBlank()) {
                return val.trim();
            }
        }
        return "";
    }

    private static String defaultIfBlank(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private static double parseDouble(String raw) {
        if (raw == null || raw.isBlank()) {
            return 0.0;
        }
        try {
            return Double.parseDouble(raw.replace(",", "").replace("$", "").trim());
        } catch (NumberFormatException ignored) {
            return 0.0;
        }
    }

    private static int parseInt(String raw, int fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            return (int) Math.round(Double.parseDouble(raw.replace(",", "").trim()));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
