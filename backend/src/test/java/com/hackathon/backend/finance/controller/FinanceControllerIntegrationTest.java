package com.hackathon.backend.finance.controller;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FinanceControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void financeEndpointsShouldRequireJwtAndPersistBudgetSpendAndAllocations() throws Exception {
        mockMvc.perform(get("/api/finance/summary"))
                .andExpect(status().isUnauthorized());

        var userJwt = jwt().jwt(j -> j.subject("sub-finance-bd-001"));

        mockMvc.perform(get("/api/finance/summary").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.budgetConfig.amountUsd").value(165000.0))
                .andExpect(jsonPath("$.budgetConfig.onboardingCompleted").value(false))
                .andExpect(jsonPath("$.spendItems", hasSize(greaterThanOrEqualTo(10))))
                .andExpect(jsonPath("$.monthlyStats", hasSize(12)));

        mockMvc.perform(put("/api/finance/budget-config")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "enabled": true,
                                  "amountUsd": 190000,
                                  "frequency": "Mensual",
                                  "nextResetDay": 1,
                                  "costCenter": "Cloud FinOps Prod",
                                  "warningThresholdPct": 85,
                                  "criticalThresholdPct": 100,
                                  "onboardingCompleted": true,
                                  "selectedSources": ["CLOUD_BILLING_CUR", "EC2_COMPUTE", "BEDROCK_GENAI"]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amountUsd").value(190000.0))
                .andExpect(jsonPath("$.warningThresholdPct").value(85))
                .andExpect(jsonPath("$.onboardingCompleted").value(true))
                .andExpect(jsonPath("$.selectedSources", hasSize(3)));

        String createdSpendJson = mockMvc.perform(post("/api/finance/spend-items")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "NAT Gateway Extra",
                                  "category": "NAT & Network",
                                  "environment": "dev",
                                  "amountUsd": 2500
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("NAT Gateway Extra"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode createdSpend = objectMapper.readTree(createdSpendJson);
        long spendId = createdSpend.get("id").asLong();

        mockMvc.perform(post("/api/finance/allocations")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "source": "AWS Credits FinOps",
                                  "amountUsd": 12000
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amountUsd").value(12000.0));

        mockMvc.perform(delete("/api/finance/spend-items/" + spendId).with(userJwt))
                .andExpect(status().isNoContent());
    }
}
