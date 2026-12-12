package com.hackathon.backend.radar.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.exception.InvalidFileException;
import com.hackathon.backend.radar.model.CloudUsageRecord;
import com.hackathon.backend.radar.model.DataSourceType;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class RadarDatasetParserTest {

    private final RadarDatasetParser parser = new RadarDatasetParser(new ObjectMapper());

    @Test
    void shouldStreamParseFinOpsCsvAndNormalizeOwnerTag() {
        String csv = """
                record_id,date,account_id,region,environment,service,resource_id,resource_type,owner_tag,state,usage_type,usage_quantity,cost_usd,avg_cpu_pct,p95_cpu_pct,avg_memory_pct,network_gb_out,requests_count,error_rate_pct,idle_hours,storage_gb,tokens_used,auto_stop_enabled
                EC2-1,2026-12-05,acct-dev-02,us-east-1,STAGING,EC2,i-0ec20001,m6i.2xlarge,,running,BoxUsage:m6i.2xlarge,24,21.50,4.5,7.2,15.0,2.1,15,0.1,19,0,0,false
                """;
        List<CloudUsageRecord> out = new ArrayList<>();
        long count = parser.streamParse(
                new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8)),
                "02_ec2_compute.csv",
                DataSourceType.EC2_COMPUTE,
                out::add);

        assertThat(count).isEqualTo(1L);
        assertThat(out).hasSize(1);
        assertThat(out.get(0).environment()).isEqualTo("staging");
        assertThat(out.get(0).ownerTag()).isEqualTo("untagged");
        assertThat(out.get(0).costUsd()).isEqualTo(21.50);
        assertThat(out.get(0).avgCpuPct()).isEqualTo(4.5);
        assertThat(out.get(0).idleHours()).isEqualTo(19);
    }

    @Test
    void shouldParseBedrockAndNatJsonRecords() {
        String json = """
                [
                  {
                    "record_id": "BDR-1",
                    "date": "2026-12-06",
                    "environment": "prod",
                    "service": "Amazon Bedrock",
                    "resource_id": "br-model-1",
                    "resource_type": "anthropic.claude-3-5-sonnet",
                    "owner_tag": "team-ai-core",
                    "cost_usd": 45.0,
                    "tokens_used": 3000000
                  }
                ]
                """;

        List<CloudUsageRecord> out = new ArrayList<>();
        long count = parser.streamParse(
                new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)),
                "bedrock.json",
                DataSourceType.BEDROCK_GENAI,
                out::add);

        assertThat(count).isEqualTo(1L);
        assertThat(out.get(0).tokensUsed()).isEqualTo(3_000_000L);
        assertThat(out.get(0).service()).isEqualTo("Amazon Bedrock");
    }

    @Test
    void shouldRejectEmptyFile() {
        assertThatThrownBy(() -> parser.streamParse(
                new ByteArrayInputStream(new byte[0]),
                "empty.csv",
                DataSourceType.CLOUD_BILLING_CUR,
                r -> {}))
                .isInstanceOf(InvalidFileException.class);
    }
}
