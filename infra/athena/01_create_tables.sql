-- ============================================================================
-- Amazon Athena / AWS Glue Data Catalog DDL — Radar FinOps de Fugas en Nube
-- Reemplaza `TU_BUCKET_S3` por el nombre real de tu bucket en Amazon S3.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS cloud_finops_radar_db;

CREATE EXTERNAL TABLE IF NOT EXISTS cloud_finops_radar_db.cloud_usage_curated (
  source_dataset STRING,
  record_id STRING,
  `date` STRING,
  account_id STRING,
  region STRING,
  environment STRING,
  service STRING,
  resource_id STRING,
  resource_type STRING,
  owner_tag STRING,
  state STRING,
  usage_type STRING,
  usage_quantity DOUBLE,
  cost_usd DOUBLE,
  avg_cpu_pct DOUBLE,
  p95_cpu_pct DOUBLE,
  avg_memory_pct DOUBLE,
  network_gb_out DOUBLE,
  requests_count BIGINT,
  error_rate_pct DOUBLE,
  idle_hours INT,
  storage_gb INT,
  tokens_used BIGINT,
  auto_stop_enabled BOOLEAN
)
ROW FORMAT SERDE 'org.openx.data.jsonserde.JsonSerDe'
LOCATION 's3://TU_BUCKET_S3/curated/';

-- Vista consolidada con métricas calculadas de desperdicio FinOps y eficiencia cloud
CREATE OR REPLACE VIEW cloud_finops_radar_db.vw_cloud_finops_efficiency AS
SELECT
  `date`,
  account_id,
  region,
  environment,
  service,
  resource_id,
  resource_type,
  owner_tag,
  state,
  usage_type,
  cost_usd,
  avg_cpu_pct,
  p95_cpu_pct,
  avg_memory_pct,
  network_gb_out,
  requests_count,
  error_rate_pct,
  idle_hours,
  storage_gb,
  tokens_used,
  auto_stop_enabled,
  CASE
    WHEN state IN ('unattached', 'unused') OR (service = 'ELB' AND requests_count = 0) THEN cost_usd
    WHEN environment IN ('dev', 'staging', 'qa') AND idle_hours >= 14 AND NOT auto_stop_enabled THEN ROUND(cost_usd * 0.65, 2)
    WHEN service IN ('EC2', 'RDS') AND avg_cpu_pct > 0 AND avg_cpu_pct < 10.0 THEN ROUND(cost_usd * 0.50, 2)
    WHEN service = 'NAT Gateway' AND network_gb_out > 200 THEN ROUND(network_gb_out * 0.045, 2)
    WHEN service = 'Lambda' AND error_rate_pct >= 20.0 THEN ROUND(cost_usd * (error_rate_pct / 100.0), 2)
    WHEN service = 'Amazon Bedrock' AND resource_type LIKE '%sonnet%' AND tokens_used > 1000000 THEN ROUND(cost_usd * 0.60, 2)
    WHEN service IN ('S3', 'CloudWatch') AND (resource_type LIKE '%NoLifecycle%' OR resource_type LIKE '%NoRetention%') THEN ROUND(cost_usd * 0.45, 2)
    ELSE 0.0
  END AS estimated_waste_usd
FROM cloud_finops_radar_db.cloud_usage_curated;
