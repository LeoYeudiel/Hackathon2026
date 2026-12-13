package com.hackathon.backend.dto;

import java.time.Instant;
import java.util.Map;

public record ExchangeRatesResponse(
        String base,
        Map<String, Double> rates,
        boolean live,
        String source,
        String rateDate,
        Instant fetchedAt) {
}
