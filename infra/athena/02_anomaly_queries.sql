-- ============================================================================
-- Consultas SQL Analíticas en Amazon Athena — Radar de Fugas Silenciosas
-- ============================================================================

-- 1. Cruce Turno x Día de la semana: gasto de insumos, merma y entregas
SELECT
  day_of_week,
  shift,
  COUNT(*) AS operaciones,
  ROUND(AVG(amount_mxn), 2) AS gasto_promedio_mxn,
  ROUND(AVG(waste_qty), 2) AS merma_promedio_unidades,
  ROUND(AVG(deliveries_completed), 2) AS entregas_promedio,
  ROUND(AVG(kwh_consumed), 2) AS kwh_promedio
FROM radar_fugas_db.vw_cruce_operativo_diario
GROUP BY day_of_week, shift
ORDER BY gasto_promedio_mxn DESC;

-- 2. Detección de desperdicio energético y tiempos muertos vs entregas
SELECT
  plant_id,
  shift,
  day_of_week,
  ROUND(AVG(kwh_consumed), 2) AS avg_kwh,
  ROUND(AVG(idle_minutes), 2) AS avg_idle_minutes,
  ROUND(AVG(deliveries_completed), 2) AS avg_deliveries,
  ROUND(AVG(kwh_por_entrega), 2) AS avg_kwh_per_delivery
FROM radar_fugas_db.vw_cruce_operativo_diario
GROUP BY plant_id, shift, day_of_week
HAVING AVG(kwh_por_entrega) > 15
ORDER BY avg_kwh_per_delivery DESC;

-- 3. Proveedores con sobrecosto unitario y alta merma en inventario
SELECT
  supplier,
  shift,
  COUNT(*) AS facturas,
  ROUND(AVG(unit_cost_mxn), 2) AS costo_unitario_promedio,
  SUM(waste_qty) AS merma_total_unidades,
  ROUND(SUM(waste_qty * unit_cost_mxn), 2) AS impacto_merma_mxn
FROM radar_fugas_db.vw_cruce_operativo_diario
GROUP BY supplier, shift
ORDER BY impacto_merma_mxn DESC;
