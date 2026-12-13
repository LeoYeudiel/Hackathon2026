package com.hackathon.backend.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.dto.ExchangeRatesResponse;
import org.junit.jupiter.api.Test;

class ExchangeRateServiceTest {

    @Test
    void shouldReturnFallbackUsdEurAndMxnRatesWhenLiveDisabled() {
        ExchangeRateService service = new ExchangeRateService(new ObjectMapper(), false);
        ExchangeRatesResponse rates = service.getCurrentRates();

        assertThat(rates.base()).isEqualTo("USD");
        assertThat(rates.live()).isFalse();
        assertThat(rates.rates().get("USD")).isEqualTo(1.0);
        assertThat(rates.rates().get("EUR")).isGreaterThan(0.0);
        assertThat(rates.rates().get("MXN")).isGreaterThan(0.0);
    }
}
