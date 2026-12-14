-- ============================================================================
-- Consultas SQL Analíticas en Amazon Athena — Radar FinOps de Fugas en Nube
-- ============================================================================

-- 1. Cómputo y BD sobredimensionados o encendidos 24/7 en entornos No-Prod (EC2 / RDS)
SELECT
  service,
  environment,
  resource_type,
  COUNT(*) AS muestras,
  ROUND(SUM(cost_usd), 2) AS gasto_total_usd,
  ROUND(SUM(estimated_waste_usd), 2) AS desperdicio_usd,
  ROUND(AVG(avg_cpu_pct), 2) AS cpu_promedio_pct,
  ROUND(AVG(idle_hours), 1) AS horas_ociosas_prom
FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
WHERE service IN ('EC2', 'RDS')
GROUP BY service, environment, resource_type
ORDER BY desperdicio_usd DESC;

-- 2. Anomalías de Red (NAT Gateway), Serverless (Lambda reintentos) y Logs (CloudWatch)
SELECT
  `date`,
  service,
  environment,
  ROUND(SUM(cost_usd), 2) AS gasto_diario_usd,
  ROUND(SUM(network_gb_out), 2) AS salida_red_gb,
  ROUND(AVG(error_rate_pct), 2) AS tasa_error_pct,
  ROUND(SUM(estimated_waste_usd), 2) AS fuga_estimada_usd
FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
WHERE service IN ('NAT Gateway', 'Lambda', 'CloudWatch')
GROUP BY `date`, service, environment
HAVING SUM(estimated_waste_usd) > 0
ORDER BY fuga_estimada_usd DESC
LIMIT 30;

-- 3. Consumo anómalo de tokens en Amazon Bedrock (optimización de modelos y caché)
SELECT
  `date`,
  resource_id,
  resource_type AS modelo_bedrock,
  SUM(tokens_used) AS tokens_totales,
  ROUND(SUM(cost_usd), 2) AS gasto_usd,
  ROUND(SUM(estimated_waste_usd), 2) AS ahorro_con_routing_usd
FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
WHERE service = 'Amazon Bedrock'
GROUP BY `date`, resource_id, resource_type
ORDER BY gasto_usd DESC
LIMIT 25;

-- 4. Recursos zombis (EBS/ELB/S3) y gasto sin etiqueta Owner (Untagged Spend)
SELECT
  service,
  state,
  CASE WHEN owner_tag = 'untagged' THEN 'SIN ETIQUETA' ELSE 'ETIQUETADO' END AS gobierno,
  COUNT(*) AS registros,
  ROUND(SUM(cost_usd), 2) AS gasto_usd,
  ROUND(SUM(estimated_waste_usd), 2) AS desperdicio_usd
FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
GROUP BY service, state, CASE WHEN owner_tag = 'untagged' THEN 'SIN ETIQUETA' ELSE 'ETIQUETADO' END
ORDER BY gasto_usd DESC;
