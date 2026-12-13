package com.hackathon.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.dto.ExchangeRatesResponse;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Obtiene y cachea el tipo de cambio vigente USD -> EUR / MXN con respaldo seguro.
 */
@Service
public class ExchangeRateService {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRateService.class);
    private static final Duration CACHE_TTL = Duration.ofMinutes(60);
    private static final double DEFAULT_EUR_RATE = 0.92;
    private static final double DEFAULT_MXN_RATE = 19.80;

    private final ObjectMapper objectMapper;
    private final boolean fetchLive;
    private final HttpClient httpClient;

    private volatile ExchangeRatesResponse cached;

    public ExchangeRateService(
            ObjectMapper objectMapper,
            @Value("${app.fx.fetch-live:true}") boolean fetchLive) {
        this.objectMapper = objectMapper;
        this.fetchLive = fetchLive;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(4))
                .build();
    }

    public ExchangeRatesResponse getCurrentRates() {
        ExchangeRatesResponse current = cached;
        if (current != null && current.fetchedAt() != null
                && Duration.between(current.fetchedAt(), Instant.now()).compareTo(CACHE_TTL) < 0) {
            return current;
        }

        ExchangeRatesResponse refreshed = fetchLive
                ? fetchFromProviders().orElseGet(this::fallbackResponse)
                : fallbackResponse();
        cached = refreshed;
        return refreshed;
    }

    private Optional<ExchangeRatesResponse> fetchFromProviders() {
        Optional<ExchangeRatesResponse> frankfurter = fetchFrankfurter();
        if (frankfurter.isPresent()) {
            return frankfurter;
        }
        return fetchOpenErApi();
    }

    private Optional<ExchangeRatesResponse> fetchFrankfurter() {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.frankfurter.app/latest?from=USD&to=EUR,MXN"))
                    .timeout(Duration.ofSeconds(4))
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return Optional.empty();
            }
            JsonNode root = objectMapper.readTree(resp.body());
            JsonNode ratesNode = root.path("rates");
            double eur = ratesNode.path("EUR").asDouble(0.0);
            double mxn = ratesNode.path("MXN").asDouble(0.0);
            if (eur <= 0.0 || mxn <= 0.0) {
                return Optional.empty();
            }
            String date = root.path("date").asText(LocalDate.now().toString());
            return Optional.of(new ExchangeRatesResponse(
                    "USD",
                    buildRatesMap(eur, mxn),
                    true,
                    "Frankfurter ECB",
                    date,
                    Instant.now()));
        } catch (Exception ex) {
            log.debug("No se pudo obtener tipo de cambio en Frankfurter: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<ExchangeRatesResponse> fetchOpenErApi() {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://open.er-api.com/v6/latest/USD"))
                    .timeout(Duration.ofSeconds(4))
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return Optional.empty();
            }
            JsonNode root = objectMapper.readTree(resp.body());
            JsonNode ratesNode = root.path("rates");
            double eur = ratesNode.path("EUR").asDouble(0.0);
            double mxn = ratesNode.path("MXN").asDouble(0.0);
            if (eur <= 0.0 || mxn <= 0.0) {
                return Optional.empty();
            }
            return Optional.of(new ExchangeRatesResponse(
                    "USD",
                    buildRatesMap(eur, mxn),
                    true,
                    "Open Exchange Rates",
                    LocalDate.now().toString(),
                    Instant.now()));
        } catch (Exception ex) {
            log.debug("No se pudo obtener tipo de cambio en open.er-api: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    public ExchangeRatesResponse fallbackResponse() {
        return new ExchangeRatesResponse(
                "USD",
                buildRatesMap(DEFAULT_EUR_RATE, DEFAULT_MXN_RATE),
                false,
                "Fallback FinOps",
                LocalDate.now().toString(),
                Instant.now());
    }

    private Map<String, Double> buildRatesMap(double eur, double mxn) {
        Map<String, Double> map = new LinkedHashMap<>();
        map.put("USD", 1.0);
        map.put("EUR", round4(eur));
        map.put("MXN", round4(mxn));
        return Map.copyOf(map);
    }

    private static double round4(double value) {
        return Math.round(value * 10000.0) / 10000.0;
    }
}
