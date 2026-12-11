package com.hackathon.backend.radar.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RadarControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void radarEndpointsRequireJwtInNonLocalProfiles() throws Exception {
        mockMvc.perform(get("/api/radar/status"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldLoadDemoAndDetectTuesdayNightShiftAnomaly() throws Exception {
        var userJwt = jwt().jwt(j -> j.subject("sub-radar-demo"));

        mockMvc.perform(post("/api/radar/demo/load").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kpis.crossSourceRecordsAnalyzed").value(30))
                .andExpect(jsonPath("$.kpis.estimatedLeakageMxn").isNumber())
                .andExpect(jsonPath("$.topFindings", hasSize(3)))
                .andExpect(jsonPath("$.topFindings[0].rank").value(1))
                .andExpect(jsonPath("$.topFindings[0].title").value(containsString("Martes")))
                .andExpect(jsonPath("$.topFindings[0].title").value(containsString("Nocturno")))
                .andExpect(jsonPath("$.charts.shiftDayComparison").isArray())
                .andExpect(jsonPath("$.correlatedRows", hasSize(30)));

        mockMvc.perform(get("/api/radar/analysis/latest").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topFindings", hasSize(3)));
    }

    @Test
    void shouldAllowUploadingCustomSourcesAndRunningAnalysis() throws Exception {
        var userJwt = jwt().jwt(j -> j.subject("sub-radar-upload"));

        MockMultipartFile invoicesCsv = new MockMultipartFile(
                "file",
                "facturas.csv",
                "text/csv",
                ("""
                        invoice_id,date,shift,plant_id,supplier,category,amount_mxn,unit_cost_mxn,units_billed
                        F1,2026-11-09,Matutino,Planta Norte,ProveA,Insumos,15000,150,100
                        F2,2026-11-10,Nocturno,Planta Norte,ProveB,Insumos,24000,200,120
                        """).getBytes(StandardCharsets.UTF_8));

        MockMultipartFile energyJson = new MockMultipartFile(
                "file",
                "energia.json",
                "application/json",
                ("""
                        [
                          {"log_id":"E1","date":"2026-11-09","shift":"Matutino","plant_id":"Planta Norte","kwh_consumed":500,"deliveries_completed":40,"idle_minutes":15},
                          {"log_id":"E2","date":"2026-11-10","shift":"Nocturno","plant_id":"Planta Norte","kwh_consumed":820,"deliveries_completed":39,"idle_minutes":95}
                        ]
                        """).getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/radar/sources/INVOICES_CSV").file(invoicesCsv).with(userJwt))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.recordCount").value(2));

        mockMvc.perform(multipart("/api/radar/sources/ENERGY_LOGISTICS_JSON").file(energyJson).with(userJwt))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.recordCount").value(2));

        mockMvc.perform(post("/api/radar/analyze").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kpis.crossSourceRecordsAnalyzed").value(2))
                .andExpect(jsonPath("$.topFindings", hasSize(3)));
    }
}
