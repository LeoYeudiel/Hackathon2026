package com.hackathon.backend.radar.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.exception.InvalidFileException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class RadarDatasetParserTest {

    private final RadarDatasetParser parser = new RadarDatasetParser(new ObjectMapper());

    @Test
    void shouldParseInvoicesCsvAndNormalizeShiftAndDay() {
        String csv = """
                invoice_id,date,shift,plant_id,supplier,category,amount_mxn,unit_cost_mxn,units_billed
                FAC-1,2026-11-10,night,Planta Norte,LogiPack Express,Insumos,21900,192,114
                """;
        var records = parser.parseInvoices(csv.getBytes(StandardCharsets.UTF_8), "facturas.csv");
        assertThat(records).hasSize(1);
        assertThat(records.get(0).dayOfWeek()).isEqualTo("Martes");
        assertThat(records.get(0).shift()).isEqualTo("Nocturno");
        assertThat(records.get(0).amountMxn()).isEqualTo(21900.0);
    }

    @Test
    void shouldParseInventoryAndEnergyJson() {
        String invJson = """
                [{"record_id":"INV-1","date":"2026-11-10","shift":"Nocturno","plant_id":"Planta Norte","sku":"INS-1","item_name":"Pelicula","consumed_qty":144,"waste_qty":29,"expected_qty":112,"unit_cost_mxn":192}]
                """;
        String engJson = """
                [{"log_id":"ENE-1","date":"2026-11-10","shift":"Nocturno","plant_id":"Planta Norte","kwh_consumed":790,"deliveries_completed":41,"idle_minutes":98,"route_zone":"Norte-B","fuel_liters":128}]
                """;

        var inv = parser.parseInventory(invJson.getBytes(StandardCharsets.UTF_8), "inv.json");
        var eng = parser.parseEnergyLogistics(engJson.getBytes(StandardCharsets.UTF_8), "eng.json");

        assertThat(inv).hasSize(1);
        assertThat(inv.get(0).wasteQty()).isEqualTo(29);
        assertThat(eng).hasSize(1);
        assertThat(eng.get(0).kwhConsumed()).isEqualTo(790.0);
    }

    @Test
    void shouldRejectEmptyFile() {
        assertThatThrownBy(() -> parser.parseInvoices(new byte[0], "empty.csv"))
                .isInstanceOf(InvalidFileException.class);
    }
}
