-- ============================================================================
-- Amazon Athena / AWS Glue Data Catalog DDL — Radar de Fugas Silenciosas
-- Reemplaza `TU_BUCKET_S3` por el nombre real de tu bucket en Amazon S3.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS radar_fugas_db;

CREATE EXTERNAL TABLE IF NOT EXISTS radar_fugas_db.facturas_curated (
  invoice_id STRING,
  `date` STRING,
  day_of_week STRING,
  shift STRING,
  plant_id STRING,
  supplier STRING,
  category STRING,
  amount_mxn DOUBLE,
  unit_cost_mxn DOUBLE,
  units_billed INT
)
ROW FORMAT SERDE 'org.openx.data.jsonserde.JsonSerDe'
LOCATION 's3://TU_BUCKET_S3/curated/facturas/';

CREATE EXTERNAL TABLE IF NOT EXISTS radar_fugas_db.inventario_curated (
  record_id STRING,
  `date` STRING,
  day_of_week STRING,
  shift STRING,
  plant_id STRING,
  sku STRING,
  item_name STRING,
  consumed_qty INT,
  waste_qty INT,
  expected_qty INT,
  unit_cost_mxn DOUBLE
)
ROW FORMAT SERDE 'org.openx.data.jsonserde.JsonSerDe'
LOCATION 's3://TU_BUCKET_S3/curated/inventario/';

CREATE EXTERNAL TABLE IF NOT EXISTS radar_fugas_db.energia_logistica_curated (
  log_id STRING,
  `date` STRING,
  day_of_week STRING,
  shift STRING,
  plant_id STRING,
  kwh_consumed DOUBLE,
  deliveries_completed INT,
  idle_minutes INT,
  route_zone STRING,
  fuel_liters DOUBLE
)
ROW FORMAT SERDE 'org.openx.data.jsonserde.JsonSerDe'
LOCATION 's3://TU_BUCKET_S3/curated/energia_logistica/';

-- Vista consolidada que cruza las 3 fuentes por fecha, turno y planta
CREATE OR REPLACE VIEW radar_fugas_db.vw_cruce_operativo_diario AS
SELECT
  f.`date`,
  f.day_of_week,
  f.shift,
  f.plant_id,
  f.supplier,
  f.category,
  f.amount_mxn,
  f.unit_cost_mxn,
  i.sku,
  i.consumed_qty,
  i.waste_qty,
  i.expected_qty,
  e.kwh_consumed,
  e.deliveries_completed,
  e.idle_minutes,
  e.fuel_liters,
  ROUND(f.amount_mxn / NULLIF(e.deliveries_completed, 0), 2) AS costo_por_entrega_mxn,
  ROUND(e.kwh_consumed / NULLIF(e.deliveries_completed, 0), 2) AS kwh_por_entrega
FROM radar_fugas_db.facturas_curated f
JOIN radar_fugas_db.inventario_curated i
  ON f.`date` = i.`date` AND f.shift = i.shift AND f.plant_id = i.plant_id
JOIN radar_fugas_db.energia_logistica_curated e
  ON f.`date` = e.`date` AND f.shift = e.shift AND f.plant_id = e.plant_id;
