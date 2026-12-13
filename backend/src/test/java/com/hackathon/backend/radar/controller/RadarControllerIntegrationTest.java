package com.hackathon.backend.radar.controller;

import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RadarControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void radarEndpointsRequireJwtInNonLocalProfiles() throws Exception {
        mockMvc.perform(get("/api/radar/status"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldLoad10FinOpsSourcesAndDetectCloudWaste() throws Exception {
        var userJwt = jwt().jwt(j -> j.subject("sub-radar-finops-demo"));

        mockMvc.perform(post("/api/radar/demo/load").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sources", hasSize(10)))
                .andExpect(jsonPath("$.kpis.totalRecordsAnalyzed").value(300))
                .andExpect(jsonPath("$.kpis.totalCloudSpendUsd", greaterThan(0.0)))
                .andExpect(jsonPath("$.kpis.estimatedWasteUsd", greaterThan(0.0)))
                .andExpect(jsonPath("$.kpis.annualizedSavingsUsd", greaterThan(0.0)))
                .andExpect(jsonPath("$.topFindings", hasSize(3)))
                .andExpect(jsonPath("$.topFindings[0].rank").value(1))
                .andExpect(jsonPath("$.charts.dailySpendTrend").isArray())
                .andExpect(jsonPath("$.charts.serviceEfficiency").isArray())
                .andExpect(jsonPath("$.charts.wasteByCategory", hasSize(4)))
                .andExpect(jsonPath("$.correlatedRows").isArray());

        String latestJson = mockMvc.perform(get("/api/radar/analysis/latest").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topFindings", hasSize(3)))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode analysisNode = objectMapper.readTree(latestJson);
        String analysisId = analysisNode.get("analysisId").asText();

        mockMvc.perform(get("/api/radar/analyses").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].analysisId").value(analysisId));

        mockMvc.perform(patch("/api/radar/analysis/" + analysisId + "/findings/1/status")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"RESUELTO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.1").value("RESUELTO"));

        mockMvc.perform(get("/api/radar/analysis/" + analysisId + "/findings/status").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.1").value("RESUELTO"));
    }

    @Test
    void shouldAllowUploadingCustomCloudSourcesAndRunningAnalysis() throws Exception {
        var userJwt = jwt().jwt(j -> j.subject("sub-radar-finops-upload"));

        MockMultipartFile ec2Csv = new MockMultipartFile(
                "file",
                "ec2.csv",
                "text/csv",
                ("""
                        record_id,date,account_id,region,environment,service,resource_id,resource_type,owner_tag,state,usage_type,usage_quantity,cost_usd,avg_cpu_pct,p95_cpu_pct,avg_memory_pct,network_gb_out,requests_count,error_rate_pct,idle_hours,storage_gb,tokens_used,auto_stop_enabled
                        EC2-1,2026-12-05,acct-dev-02,us-east-1,dev,EC2,i-0ec29999,m6i.2xlarge,team-platform,running,BoxUsage,24,25.0,4.2,6.5,14.0,1.2,10,0.0,20,0,0,false
                        """).getBytes(StandardCharsets.UTF_8));

        MockMultipartFile bedrockJson = new MockMultipartFile(
                "file",
                "bedrock.json",
                "application/json",
                ("""
                        [
                          {
                            "record_id":"BDR-1",
                            "date":"2026-12-05",
                            "environment":"prod",
                            "service":"Amazon Bedrock",
                            "resource_id":"br-model-9",
                            "resource_type":"anthropic.claude-3-5-sonnet",
                            "owner_tag":"team-ai-core",
                            "cost_usd":48.0,
                            "tokens_used":3200000
                          }
                        ]
                        """).getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/radar/sources/EC2_COMPUTE").file(ec2Csv).with(userJwt))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.recordCount").value(1));

        mockMvc.perform(multipart("/api/radar/sources/BEDROCK_GENAI").file(bedrockJson).with(userJwt))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.recordCount").value(1));

        mockMvc.perform(post("/api/radar/analyze").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kpis.totalRecordsAnalyzed").value(2))
                .andExpect(jsonPath("$.topFindings", hasSize(2)));
    }

    @Test
    void shouldLoadFilteredDemoSourcesWhenRequested() throws Exception {
        var userJwt = jwt().jwt(j -> j.subject("sub-radar-filtered-demo"));

        mockMvc.perform(post("/api/radar/demo/load")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sources": ["CLOUD_BILLING_CUR", "EC2_COMPUTE", "BEDROCK_GENAI"]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kpis.totalRecordsAnalyzed").value(90))
                .andExpect(jsonPath("$.topFindings.length()", greaterThan(0)));
    }

    @Test
    void shouldIsolateRadarAnalysesAndFindingStatusesBetweenUsers() throws Exception {
        var userA = jwt().jwt(j -> j.subject("sub-radar-isolation-a"));
        var userB = jwt().jwt(j -> j.subject("sub-radar-isolation-b"));

        String analysisJsonA = mockMvc.perform(post("/api/radar/demo/load")
                        .with(userA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sources": ["CLOUD_BILLING_CUR", "EC2_COMPUTE"]
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        String analysisIdA = objectMapper.readTree(analysisJsonA).get("analysisId").asText();

        mockMvc.perform(patch("/api/radar/analysis/" + analysisIdA + "/findings/1/status")
                        .with(userA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"RESUELTO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.1").value("RESUELTO"));

        mockMvc.perform(get("/api/radar/analysis/latest").with(userB))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/radar/analyses").with(userB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(get("/api/radar/analysis/" + analysisIdA + "/findings/status").with(userB))
                .andExpect(status().isNotFound());

        mockMvc.perform(patch("/api/radar/analysis/" + analysisIdA + "/findings/1/status")
                        .with(userB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"EN_PROGRESO\"}"))
                .andExpect(status().isNotFound());
    }
}
