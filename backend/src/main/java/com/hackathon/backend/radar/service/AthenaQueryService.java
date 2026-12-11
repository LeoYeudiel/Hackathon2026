package com.hackathon.backend.radar.service;

import com.hackathon.backend.config.AwsRadarProperties;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.athena.AthenaClient;
import software.amazon.awssdk.services.athena.model.Datum;
import software.amazon.awssdk.services.athena.model.GetQueryExecutionRequest;
import software.amazon.awssdk.services.athena.model.GetQueryResultsRequest;
import software.amazon.awssdk.services.athena.model.GetQueryResultsResponse;
import software.amazon.awssdk.services.athena.model.QueryExecutionContext;
import software.amazon.awssdk.services.athena.model.QueryExecutionState;
import software.amazon.awssdk.services.athena.model.ResultConfiguration;
import software.amazon.awssdk.services.athena.model.Row;
import software.amazon.awssdk.services.athena.model.StartQueryExecutionRequest;
import software.amazon.awssdk.services.athena.model.StartQueryExecutionResponse;

@Service
public class AthenaQueryService {

    private static final Logger log = LoggerFactory.getLogger(AthenaQueryService.class);

    private final AthenaClient athenaClient;
    private final AwsRadarProperties radarProperties;

    public AthenaQueryService(AthenaClient athenaClient, AwsRadarProperties radarProperties) {
        this.athenaClient = athenaClient;
        this.radarProperties = radarProperties;
    }

    public boolean isAthenaConfigured() {
        AwsRadarProperties.AthenaProperties athena = radarProperties.getAthena();
        return athena.isEnabled()
                && athena.getOutputLocation() != null
                && !athena.getOutputLocation().isBlank();
    }

    public Optional<List<Map<String, String>>> runCrossSourceSummaryQuery() {
        if (!isAthenaConfigured()) {
            return Optional.empty();
        }

        String sql = """
                SELECT day_of_week, shift, plant_id,
                       COUNT(*) AS ops,
                       ROUND(AVG(amount_mxn), 2) AS avg_amount_mxn,
                       ROUND(AVG(waste_qty), 2) AS avg_waste_qty,
                       ROUND(AVG(deliveries_completed), 2) AS avg_deliveries,
                       ROUND(AVG(kwh_consumed), 2) AS avg_kwh
                FROM vw_cruce_operativo_diario
                GROUP BY day_of_week, shift, plant_id
                ORDER BY avg_amount_mxn DESC
                LIMIT 50
                """;
        return executeQuery(sql);
    }

    public Optional<List<Map<String, String>>> executeQuery(String sql) {
        if (!isAthenaConfigured()) {
            return Optional.empty();
        }

        AwsRadarProperties.AthenaProperties athena = radarProperties.getAthena();
        try {
            StartQueryExecutionRequest startReq = StartQueryExecutionRequest.builder()
                    .queryString(sql)
                    .queryExecutionContext(QueryExecutionContext.builder()
                            .database(athena.getDatabase())
                            .build())
                    .workGroup(athena.getWorkgroup())
                    .resultConfiguration(ResultConfiguration.builder()
                            .outputLocation(athena.getOutputLocation())
                            .build())
                    .build();

            StartQueryExecutionResponse startResp = athenaClient.startQueryExecution(startReq);
            String executionId = startResp.queryExecutionId();
            Instant deadline = Instant.now().plusSeconds(Math.max(5, athena.getTimeoutSeconds()));

            while (Instant.now().isBefore(deadline)) {
                var execResp = athenaClient.getQueryExecution(
                        GetQueryExecutionRequest.builder().queryExecutionId(executionId).build());
                QueryExecutionState state = execResp.queryExecution().status().state();
                if (state == QueryExecutionState.SUCCEEDED) {
                    return Optional.of(fetchRows(executionId));
                }
                if (state == QueryExecutionState.FAILED || state == QueryExecutionState.CANCELLED) {
                    log.warn("Consulta Athena {} finalizo con estado {}: {}",
                            executionId,
                            state,
                            execResp.queryExecution().status().stateChangeReason());
                    return Optional.empty();
                }
                Thread.sleep(600L);
            }

            log.warn("Tiempo de espera agotado para consulta Athena {}", executionId);
            return Optional.empty();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (SdkException ex) {
            log.warn("No se pudo ejecutar consulta en Amazon Athena, se usara motor local: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    private List<Map<String, String>> fetchRows(String executionId) {
        GetQueryResultsResponse results = athenaClient.getQueryResults(
                GetQueryResultsRequest.builder().queryExecutionId(executionId).build());
        List<Row> rows = results.resultSet().rows();
        if (rows.size() <= 1) {
            return List.of();
        }

        List<String> headers = rows.get(0).data().stream()
                .map(Datum::varCharValue)
                .toList();

        List<Map<String, String>> parsed = new ArrayList<>();
        for (int i = 1; i < rows.size(); i++) {
            List<Datum> cells = rows.get(i).data();
            Map<String, String> rowMap = new LinkedHashMap<>();
            for (int c = 0; c < headers.size(); c++) {
                String value = c < cells.size() ? cells.get(c).varCharValue() : "";
                rowMap.put(headers.get(c), value != null ? value : "");
            }
            parsed.add(rowMap);
        }
        return parsed;
    }
}
