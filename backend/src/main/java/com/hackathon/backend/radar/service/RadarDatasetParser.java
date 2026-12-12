package com.hackathon.backend.radar.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.exception.InvalidFileException;
import com.hackathon.backend.radar.model.CloudUsageRecord;
import com.hackathon.backend.radar.model.DataSourceType;
import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.function.Consumer;
import org.springframework.stereotype.Service;

@Service
public class RadarDatasetParser {

    private static final int READ_BUFFER_SIZE = 65_536;
    private final ObjectMapper objectMapper;

    public RadarDatasetParser(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public long streamParse(
            InputStream inputStream,
            String fileName,
            DataSourceType sourceType,
            Consumer<CloudUsageRecord> consumer) {
        if (inputStream == null) {
            throw new InvalidFileException("El archivo " + fileName + " está vacío.");
        }

        try {
            BufferedInputStream buffered = new BufferedInputStream(inputStream, READ_BUFFER_SIZE);
            buffered.mark(4096);
            int firstChar = peekFirstNonWhitespace(buffered);
            if (firstChar == -1) {
                throw new InvalidFileException("El archivo " + fileName + " no contiene datos.");
            }
            buffered.reset();

            if (firstChar == '[' || firstChar == '{') {
                return parseJsonStream(buffered, fileName, sourceType, consumer);
            }
            return parseCsvStream(buffered, fileName, sourceType, consumer);
        } catch (IOException ex) {
            throw new InvalidFileException("Error al leer el archivo " + fileName + ": " + ex.getMessage());
        }
    }

    private long parseCsvStream(
            InputStream inputStream,
            String fileName,
            DataSourceType sourceType,
            Consumer<CloudUsageRecord> consumer) throws IOException {
        BufferedReader reader = new BufferedReader(
                new InputStreamReader(inputStream, StandardCharsets.UTF_8), READ_BUFFER_SIZE);

        String headerLine = reader.readLine();
        if (headerLine == null || headerLine.isBlank()) {
            throw new InvalidFileException("El archivo CSV " + fileName + " no tiene cabeceras.");
        }
        if (headerLine.charAt(0) == '\uFEFF') {
            headerLine = headerLine.substring(1);
        }

        String[] headers = splitSimpleCsv(headerLine);
        Map<String, Integer> idxMap = new HashMap<>();
        for (int i = 0; i < headers.length; i++) {
            String key = headers[i].trim().toLowerCase(Locale.ROOT);
            if (!key.isEmpty()) {
                idxMap.put(key, i);
            }
        }

        int iRecordId = findIndex(idxMap, "record_id", "id");
        int iDate = findIndex(idxMap, "date", "fecha");
        int iAccount = findIndex(idxMap, "account_id", "account");
        int iRegion = findIndex(idxMap, "region");
        int iEnv = findIndex(idxMap, "environment", "env");
        int iService = findIndex(idxMap, "service", "servicio");
        int iResourceId = findIndex(idxMap, "resource_id", "resource");
        int iResourceType = findIndex(idxMap, "resource_type", "instance_type", "type");
        int iOwner = findIndex(idxMap, "owner_tag", "owner");
        int iState = findIndex(idxMap, "state", "status");
        int iUsageType = findIndex(idxMap, "usage_type");
        int iUsageQty = findIndex(idxMap, "usage_quantity", "quantity");
        int iCost = findIndex(idxMap, "cost_usd", "cost", "amount_usd");
        int iAvgCpu = findIndex(idxMap, "avg_cpu_pct", "cpu_pct");
        int iP95Cpu = findIndex(idxMap, "p95_cpu_pct");
        int iAvgMem = findIndex(idxMap, "avg_memory_pct", "memory_pct");
        int iNetOut = findIndex(idxMap, "network_gb_out", "network_gb");
        int iRequests = findIndex(idxMap, "requests_count", "invocations_count", "requests");
        int iErrorRate = findIndex(idxMap, "error_rate_pct");
        int iIdleHours = findIndex(idxMap, "idle_hours");
        int iStorageGb = findIndex(idxMap, "storage_gb");
        int iTokens = findIndex(idxMap, "tokens_used", "tokens");
        int iAutoStop = findIndex(idxMap, "auto_stop_enabled");

        String[] cols = new String[Math.max(headers.length, 24)];
        long count = 0;
        String line;
        while ((line = reader.readLine()) != null) {
            if (line.isBlank()) {
                continue;
            }
            int parsedCols = splitCsvIntoBuffer(line, cols);
            String date = cleanDate(col(cols, parsedCols, iDate));
            if (date.isEmpty()) {
                continue;
            }
            count++;

            String service = defaultIfBlank(col(cols, parsedCols, iService), sourceType.getServiceName());
            String ownerRaw = col(cols, parsedCols, iOwner);
            String ownerTag = ownerRaw.isEmpty() ? "untagged" : ownerRaw;

            CloudUsageRecord record = new CloudUsageRecord(
                    defaultIfBlank(col(cols, parsedCols, iRecordId), sourceType.name() + "-" + count),
                    date,
                    defaultIfBlank(col(cols, parsedCols, iAccount), "acct-prod-01"),
                    defaultIfBlank(col(cols, parsedCols, iRegion), "us-east-1"),
                    defaultIfBlank(col(cols, parsedCols, iEnv), "prod").toLowerCase(Locale.ROOT),
                    service,
                    defaultIfBlank(col(cols, parsedCols, iResourceId), "res-" + count),
                    defaultIfBlank(col(cols, parsedCols, iResourceType), "standard"),
                    ownerTag,
                    defaultIfBlank(col(cols, parsedCols, iState), "active").toLowerCase(Locale.ROOT),
                    defaultIfBlank(col(cols, parsedCols, iUsageType), "StandardUsage"),
                    parseDouble(col(cols, parsedCols, iUsageQty)),
                    parseDouble(col(cols, parsedCols, iCost)),
                    parseDouble(col(cols, parsedCols, iAvgCpu)),
                    parseDouble(col(cols, parsedCols, iP95Cpu)),
                    parseDouble(col(cols, parsedCols, iAvgMem)),
                    parseDouble(col(cols, parsedCols, iNetOut)),
                    parseLong(col(cols, parsedCols, iRequests)),
                    parseDouble(col(cols, parsedCols, iErrorRate)),
                    parseInt(col(cols, parsedCols, iIdleHours)),
                    parseInt(col(cols, parsedCols, iStorageGb)),
                    parseLong(col(cols, parsedCols, iTokens)),
                    parseBoolean(col(cols, parsedCols, iAutoStop)));

            consumer.accept(record);
        }

        if (count == 0) {
            throw new InvalidFileException("No se encontraron registros válidos en " + fileName);
        }
        return count;
    }

    private long parseJsonStream(
            InputStream inputStream,
            String fileName,
            DataSourceType sourceType,
            Consumer<CloudUsageRecord> consumer) throws IOException {
        String text = new String(inputStream.readAllBytes(), StandardCharsets.UTF_8)
                .replace("\uFEFF", "")
                .trim();

        long count = 0;
        try {
            JsonNode root = objectMapper.readTree(text);
            if (root.isArray()) {
                for (JsonNode node : root) {
                    if (emitJsonNode(node, sourceType, count + 1, consumer)) {
                        count++;
                    }
                }
            } else if (root.isObject() && root.has("records") && root.get("records").isArray()) {
                for (JsonNode node : root.get("records")) {
                    if (emitJsonNode(node, sourceType, count + 1, consumer)) {
                        count++;
                    }
                }
            } else if (root.isObject()) {
                if (emitJsonNode(root, sourceType, 1, consumer)) {
                    count++;
                }
            }
        } catch (IOException ex) {
            // Fallback a NDJSON (una línea JSON por registro)
            String[] lines = text.split("\\r?\\n");
            for (String line : lines) {
                String trimmed = line.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                JsonNode node = objectMapper.readTree(trimmed);
                if (emitJsonNode(node, sourceType, count + 1, consumer)) {
                    count++;
                }
            }
        }

        if (count == 0) {
            throw new InvalidFileException("No se encontraron registros JSON válidos en " + fileName);
        }
        return count;
    }

    private boolean emitJsonNode(
            JsonNode node,
            DataSourceType sourceType,
            long seq,
            Consumer<CloudUsageRecord> consumer) {
        if (node == null || !node.isObject()) {
            return false;
        }
        String date = cleanDate(textNode(node, "date", "fecha"));
        if (date.isEmpty()) {
            return false;
        }
        String owner = textNode(node, "owner_tag", "owner");
        CloudUsageRecord record = new CloudUsageRecord(
                defaultIfBlank(textNode(node, "record_id", "id"), sourceType.name() + "-" + seq),
                date,
                defaultIfBlank(textNode(node, "account_id", "account"), "acct-prod-01"),
                defaultIfBlank(textNode(node, "region"), "us-east-1"),
                defaultIfBlank(textNode(node, "environment", "env"), "prod").toLowerCase(Locale.ROOT),
                defaultIfBlank(textNode(node, "service", "servicio"), sourceType.getServiceName()),
                defaultIfBlank(textNode(node, "resource_id", "resource"), "res-" + seq),
                defaultIfBlank(textNode(node, "resource_type", "instance_type"), "standard"),
                owner.isEmpty() ? "untagged" : owner,
                defaultIfBlank(textNode(node, "state", "status"), "active").toLowerCase(Locale.ROOT),
                defaultIfBlank(textNode(node, "usage_type"), "StandardUsage"),
                parseDouble(textNode(node, "usage_quantity", "quantity")),
                parseDouble(textNode(node, "cost_usd", "cost")),
                parseDouble(textNode(node, "avg_cpu_pct", "cpu_pct")),
                parseDouble(textNode(node, "p95_cpu_pct")),
                parseDouble(textNode(node, "avg_memory_pct")),
                parseDouble(textNode(node, "network_gb_out")),
                parseLong(textNode(node, "requests_count", "invocations_count")),
                parseDouble(textNode(node, "error_rate_pct")),
                parseInt(textNode(node, "idle_hours")),
                parseInt(textNode(node, "storage_gb")),
                parseLong(textNode(node, "tokens_used", "tokens")),
                parseBoolean(textNode(node, "auto_stop_enabled")));
        consumer.accept(record);
        return true;
    }

    private static int peekFirstNonWhitespace(BufferedInputStream stream) throws IOException {
        int b;
        int inspected = 0;
        while (inspected < 4096 && (b = stream.read()) != -1) {
            inspected++;
            if (b == 0xEF || b == 0xBB || b == 0xBF) {
                continue;
            }
            if (!Character.isWhitespace(b)) {
                return b;
            }
        }
        return -1;
    }

    private static String[] splitSimpleCsv(String line) {
        String[] buffer = new String[64];
        int count = splitCsvIntoBuffer(line, buffer);
        String[] out = new String[count];
        System.arraycopy(buffer, 0, out, 0, count);
        return out;
    }

    private static int splitCsvIntoBuffer(String line, String[] out) {
        int len = line.length();
        int colIdx = 0;
        int start = 0;
        boolean hasQuotes = line.indexOf('"') >= 0;

        if (!hasQuotes) {
            for (int i = 0; i < len && colIdx < out.length - 1; i++) {
                if (line.charAt(i) == ',') {
                    out[colIdx++] = line.substring(start, i).trim();
                    start = i + 1;
                }
            }
            if (colIdx < out.length) {
                out[colIdx++] = line.substring(start).trim();
            }
            return colIdx;
        }

        StringBuilder current = new StringBuilder(32);
        boolean inQuotes = false;
        for (int i = 0; i < len; i++) {
            char ch = line.charAt(i);
            if (ch == '"') {
                if (inQuotes && i + 1 < len && line.charAt(i + 1) == '"') {
                    current.append('"');
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch == ',' && !inQuotes) {
                if (colIdx < out.length) {
                    out[colIdx++] = current.toString().trim();
                }
                current.setLength(0);
            } else {
                current.append(ch);
            }
        }
        if (colIdx < out.length) {
            out[colIdx++] = current.toString().trim();
        }
        return colIdx;
    }

    private static int findIndex(Map<String, Integer> map, String... candidates) {
        for (String key : candidates) {
            Integer idx = map.get(key);
            if (idx != null) {
                return idx;
            }
        }
        return -1;
    }

    private static String col(String[] cols, int count, int index) {
        if (index < 0 || index >= count) {
            return "";
        }
        return cols[index] != null ? cols[index] : "";
    }

    private static String textNode(JsonNode node, String... keys) {
        for (String key : keys) {
            JsonNode val = node.get(key);
            if (val != null && !val.isNull()) {
                String text = val.asText("").trim();
                if (!text.isEmpty()) {
                    return text;
                }
            }
        }
        return "";
    }

    private static String cleanDate(String rawDate) {
        if (rawDate == null || rawDate.isBlank()) {
            return "";
        }
        String trimmed = rawDate.trim();
        return trimmed.length() >= 10 ? trimmed.substring(0, 10) : trimmed;
    }

    private static String defaultIfBlank(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private static double parseDouble(String raw) {
        if (raw == null || raw.isBlank()) {
            return 0.0;
        }
        try {
            return Double.parseDouble(raw);
        } catch (NumberFormatException ignored) {
            return 0.0;
        }
    }

    private static int parseInt(String raw) {
        if (raw == null || raw.isBlank()) {
            return 0;
        }
        try {
            return (int) Math.round(Double.parseDouble(raw));
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }

    private static long parseLong(String raw) {
        if (raw == null || raw.isBlank()) {
            return 0L;
        }
        try {
            return Math.round(Double.parseDouble(raw));
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private static boolean parseBoolean(String raw) {
        if (raw == null || raw.isBlank()) {
            return false;
        }
        String lower = raw.trim().toLowerCase(Locale.ROOT);
        return "true".equals(lower) || "1".equals(lower) || "yes".equals(lower);
    }
}
