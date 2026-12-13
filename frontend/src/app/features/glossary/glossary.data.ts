import type { AppLanguage } from '../../core/i18n/translations';
import { GLOSSARY_ENTRIES_EN } from './glossary.data.en';

export type GlossaryCategory = 'ALL' | 'LEAKS' | 'CSV_COLUMNS' | 'FINOPS_CONCEPTS';

export type GlossarySeverity = 'Crítica' | 'Alta' | 'Media' | 'Informativa';

export interface GlossaryEntry {
  id: string;
  category: Exclude<GlossaryCategory, 'ALL'>;
  badge: string;
  title: string;
  subtitle: string;
  severity?: GlossarySeverity;
  wasteFormula?: string;
  triggerRule?: string;
  description: string;
  rootCauses: string[];
  remediationSteps: string[];
  awsCliExample?: string;
  relatedColumns?: string[];
  keywords: string[];
}

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  // =========================================================================
  // 1. CAUSAS DE FUGAS EN LOS 10 SERVICIOS AWS
  // =========================================================================
  {
    id: 'leak-cur',
    category: 'LEAKS',
    badge: '1. Billing CUR',
    title: 'AWS Cost & Usage Report (CUR) — Desviaciones y Gasto Sin Etiquetas',
    subtitle: 'Línea base de facturación consolidada por cuenta, entorno y propietario',
    severity: 'Media',
    triggerRule: 'service contiene "billing" con network_gb_out promedio >= 120 GB o tokens_used > 100,000; o owner_tag vacío',
    wasteFormula: '35% del costo de líneas CUR con desviación + 15% penalización de gobierno en recursos sin owner_tag',
    description:
      'El reporte CUR es la fuente de verdad financiera de AWS. Cuando aparecen cargos de transferencia saliente anómala, consumo GenAI no asignado o filas sin etiqueta Owner, resulta imposible imputar costos (showback/chargeback) y las fugas pasan desapercibidas entre cuentas.',
    rootCauses: [
      'Despliegues manuales por consola o Terraform sin política de tagging obligatorio (Tag Policies / SCP).',
      'Cuentas sandbox compartidas donde múltiples equipos crean recursos sin owner_tag.',
      'Transferencias cross-region o salida a internet acumuladas en líneas generales del CUR.',
    ],
    remediationSteps: [
      'Activar AWS Organizations Tag Policies exigiendo owner_tag, environment y cost_center.',
      'Habilitar Cost Allocation Tags en Billing Console y configurar AWS Budgets con alertas al 80% y 100%.',
      'Auditar semanalmente el KPI de Gasto Sin Etiquetas (Untagged Spend) hasta llevarlo a $0.',
    ],
    awsCliExample: 'aws resourcegroupstaggingapi get-resources --query "ResourceTagMappingList[?length(Tags)==\`0\`].ResourceARN"',
    relatedColumns: ['service', 'cost_usd', 'owner_tag', 'network_gb_out', 'tokens_used'],
    keywords: ['cur', 'billing', 'facturacion', 'untagged', 'etiquetas', 'owner', 'showback'],
  },
  {
    id: 'leak-ec2',
    category: 'LEAKS',
    badge: '2. Amazon EC2',
    title: 'Amazon EC2 — Instancias Ociosas 24/7 y Sobredimensionamiento',
    subtitle: 'Cómputo encendido fuera de horario laboral en dev, staging o qa',
    severity: 'Crítica',
    triggerRule: 'environment en (dev, staging, qa) y (idle_hours >= 12 h/día o avg_cpu_pct < 12%)',
    wasteFormula: '65% de desperdicio si cumple CPU < 12% e inactividad >= 12h/día; 50% si cumple una de las dos condiciones',
    description:
      'Las instancias EC2 en entornos no productivos suelen quedar encendidas 168 horas a la semana cuando el equipo solo trabaja ~45 horas. Además, elegir familias sobre-aprovisionadas (ej. m5.2xlarge con <10% de CPU) multiplica innecesariamente la factura mensual.',
    rootCauses: [
      'Falta de AWS Instance Scheduler para apagar instancias dev/staging/qa por la noche y fines de semana (auto_stop_enabled = false).',
      'Dimensionamiento basado en estimaciones máximas históricas sin revisar AWS Compute Optimizer.',
      'Instancias legacy de prueba que nadie apagó tras concluir un sprint.',
    ],
    remediationSteps: [
      'Implementar apagado automático nocturno (19:00 a 08:00 y fines de semana) para ahorrar ~65% del costo en dev/qa.',
      'Aplicar Rightsizing bajando un nivel de tamaño o migrando a instancias Graviton (t4g / m7g).',
      'Cubrir cargas estables de producción con Compute Savings Plans (1 año, No Upfront).',
    ],
    awsCliExample: 'aws ec2 stop-instances --instance-ids i-0123456789abcdef0',
    relatedColumns: ['environment', 'avg_cpu_pct', 'idle_hours', 'auto_stop_enabled', 'resource_type'],
    keywords: ['ec2', 'computo', 'ociosas', '24/7', 'cpu', 'rightsizing', 'auto_stop', 'dev', 'staging'],
  },
  {
    id: 'leak-rds',
    category: 'LEAKS',
    badge: '3. Amazon RDS',
    title: 'Amazon RDS — Bases de Datos Sobredimensionadas y Encendidas 24/7',
    subtitle: 'Motores relacionales con baja utilización de CPU/RAM en entornos no productivos',
    severity: 'Crítica',
    triggerRule: 'service contiene "rds", environment en (dev, staging, qa) y (idle_hours >= 12 o avg_cpu_pct < 12%)',
    wasteFormula: '50% a 65% del costo mensual del motor RDS',
    description:
      'Una instancia RDS (PostgreSQL, MySQL, Oracle o SQL Server) cobra por hora de instancia, almacenamiento provisionado y IOPS aunque no reciba consultas durante 14 horas cada día.',
    rootCauses: [
      'Clones de bases productivas (ej. db.r5.xlarge Multi-AZ) levantados en staging sin reducir tamaño ni Multi-AZ.',
      'Entornos de QA que permanecen activos de madrugada sin Schedule Stop/Start.',
      'Cargas intermitentes que podrían correr en Aurora Serverless v2 con escalado a 0.5 ACU.',
    ],
    remediationSteps: [
      'Desactivar Multi-AZ en entornos dev/qa y bajar a instancias db.t4g.medium / db.t4g.small.',
      'Programar Lambda + EventBridge para detener instancias RDS fuera de horario (nota: AWS reinicia RDS tras 7 días detenido, automatizar ciclo).',
      'Evaluar migración de motores de prueba hacia Amazon Aurora Serverless v2.',
    ],
    awsCliExample: 'aws rds stop-db-instance --db-instance-identifier db-staging-orders',
    relatedColumns: ['environment', 'avg_cpu_pct', 'avg_memory_pct', 'idle_hours', 'auto_stop_enabled'],
    keywords: ['rds', 'database', 'sql', 'postgres', 'mysql', 'multi-az', 'ocioso', 'serverless'],
  },
  {
    id: 'leak-ebs',
    category: 'LEAKS',
    badge: '4. Amazon EBS',
    title: 'Amazon EBS — Volúmenes Huérfanos (Unattached / Zombis)',
    subtitle: 'Discos de bloque gp2/gp3/io1 que siguen cobrando tras terminar su instancia EC2',
    severity: 'Alta',
    triggerRule: 'state = "unattached" o "unused"',
    wasteFormula: '100% del costo del volumen (puntuación de anomalía 92/100)',
    description:
      'Cuando se termina una instancia EC2 cuya propiedad DeleteOnTermination está desactivada, sus volúmenes EBS quedan en estado available/unattached. Siguen facturando cada GB/mes de manera indefinida sin aportar ningún valor operativo.',
    rootCauses: [
      'Terminación manual o por Auto Scaling sin marcar DeleteOnTermination=true.',
      'Volúmenes creados para migraciones temporales o backups rápidos olvidados sin etiqueta Owner.',
      'Uso de volúmenes gp2 o io1 heredados en lugar de gp3 más económicos.',
    ],
    remediationSteps: [
      'Generar un snapshot de respaldo en S3 (costo mucho menor) antes de eliminar el volumen.',
      'Eliminar los volúmenes unattached con más de 14 días sin asociar.',
      'Migrar volúmenes gp2 activos restantes hacia gp3 (ahorro ~20% sin tiempo de inactividad).',
    ],
    awsCliExample: 'aws ec2 describe-volumes --filters Name=status,Values=available --query "Volumes[*].[VolumeId,Size,VolumeType]"',
    relatedColumns: ['state', 'storage_gb', 'cost_usd', 'owner_tag'],
    keywords: ['ebs', 'volumenes', 'unattached', 'huerfanos', 'zombi', 'gp2', 'gp3', 'snapshot'],
  },
  {
    id: 'leak-s3',
    category: 'LEAKS',
    badge: '5. Amazon S3',
    title: 'Amazon S3 — Datos Fríos en Clase Standard Sin Reglas de Lifecycle',
    subtitle: 'Buckets acumulando históricos, backups o logs sin transición automática de tier',
    severity: 'Alta',
    triggerRule: 'service contiene "s3" y resource_type contiene "NoLifecycle"',
    wasteFormula: '48% del costo mensual del bucket por almacenamiento en S3 Standard frente a IA/Glacier',
    description:
      'Almacenar terabytes de archivos que nadie lee después de 30 días en S3 Standard ($0.023/GB) cuesta hasta 5 veces más que S3 Glacier Instant Retrieval o S3 Intelligent-Tiering.',
    rootCauses: [
      'Buckets creados sin S3 Lifecycle Policies ni S3 Intelligent-Tiering.',
      'Versionado de objetos activado sin expiración de versiones antiguas (noncurrent versions).',
      'Cargas multiparte incompletas (incomplete multipart uploads) acumuladas en el tiempo.',
    ],
    remediationSteps: [
      'Activar S3 Intelligent-Tiering para buckets con patrones de acceso impredecibles.',
      'Configurar reglas de Lifecycle: mover a Standard-IA a los 30 días y Glacier Deep Archive a los 90/180 días.',
      'Agregar regla AbortIncompleteMultipartUpload después de 7 días.',
    ],
    awsCliExample: 'aws s3api put-bucket-lifecycle-configuration --bucket mi-bucket-historico --lifecycle-configuration file://lifecycle.json',
    relatedColumns: ['resource_type', 'storage_gb', 'cost_usd', 'state'],
    keywords: ['s3', 'bucket', 'lifecycle', 'standard', 'intelligent-tiering', 'glacier', 'storage'],
  },
  {
    id: 'leak-nat',
    category: 'LEAKS',
    badge: '6. NAT Gateway',
    title: 'NAT Gateway & Red — Tráfico Saliente Masivo Sin VPC Endpoint',
    subtitle: 'Transferencias de GB hacia S3 o DynamoDB pagando $0.045/GB innecesariamente',
    severity: 'Crítica',
    triggerRule: 'service contiene "nat" y network_gb_out promedio >= 180 GB por intervalo',
    wasteFormula: 'network_gb_out total × $0.045 USD/GB × 72% recuperable mediante Gateway VPC Endpoint',
    description:
      'Cuando instancias EC2, contenedores ECS o Lambdas dentro de una subred privada descargan datos de Amazon S3 o DynamoDB sin un Gateway VPC Endpoint, todo ese tráfico sale a través del NAT Gateway cobrando $0.045 por cada GB procesado.',
    rootCauses: [
      'Ausencia de Gateway VPC Endpoints gratuitos para S3 y DynamoDB en la tabla de rutas privada.',
      'Pipelines ETL o jobs de ML descargando datasets pesados repetidamente a través del NAT.',
      'Tráfico cross-AZ entre subredes de distintas zonas de disponibilidad.',
    ],
    remediationSteps: [
      'Crear un Gateway VPC Endpoint para com.amazonaws.<region>.s3 y com.amazonaws.<region>.dynamodb (costo $0 por hora y $0 por GB).',
      'Asociar el Endpoint a todas las Route Tables privadas de la VPC.',
      'Usar VPC Flow Logs para identificar los destinos con mayor volumen saliente.',
    ],
    awsCliExample: 'aws ec2 create-vpc-endpoint --vpc-id vpc-123456 --service-name com.amazonaws.us-east-1.s3 --route-table-ids rtb-abc123',
    relatedColumns: ['network_gb_out', 'resource_type', 'cost_usd'],
    keywords: ['nat', 'gateway', 'vpc', 'endpoint', 'network', 'trafico', 'egress', '0.045'],
  },
  {
    id: 'leak-elb',
    category: 'LEAKS',
    badge: '7. ELB & EIP',
    title: 'Load Balancers (ALB/NLB/CLB) Sin Tráfico y Elastic IPs Ociosas',
    subtitle: 'Infraestructura de red activa con cero peticiones reales o IPs sin asociar',
    severity: 'Alta',
    triggerRule: '(service contiene "elb" con requests_count = 0) o state en (unused, unattached)',
    wasteFormula: '100% del costo fijo horario del balanceador o EIP (score 92/100)',
    description:
      'Cada Application o Network Load Balancer cobra un cargo fijo por hora (~$16–$22/mes base) incluso si no tiene instancias detrás o recibe 0 peticiones. De forma similar, las Elastic IPs no asociadas (o asociadas a instancias detenidas) generan cargos por hora desde 2024.',
    rootCauses: [
      'Balanceadores de pruebas de concepto o microservicios retirados cuyo Target Group quedó vacío.',
      'Elastic IPs reservadas manualmente y olvidadas tras destruir stacks de CloudFormation/Terraform.',
      'Múltiples ALB dedicados a microservicios pequeños que podrían consolidarse en uno con Host/Path routing.',
    ],
    remediationSteps: [
      'Consolidar múltiples servicios detrás de un solo ALB usando reglas por path o subdominio.',
      'Eliminar balanceadores con Sum(RequestCount) == 0 durante los últimos 14 días.',
      'Liberar toda Elastic IP cuyo campo AssociationId esté vacío.',
    ],
    awsCliExample: 'aws ec2 describe-addresses --query "Addresses[?AssociationId==null].[PublicIp,AllocationId]"',
    relatedColumns: ['requests_count', 'state', 'cost_usd'],
    keywords: ['elb', 'alb', 'nlb', 'eip', 'elastic ip', 'balanceador', 'unused', 'zombi'],
  },
  {
    id: 'leak-lambda',
    category: 'LEAKS',
    badge: '8. AWS Lambda',
    title: 'AWS Lambda — Tormentas de Reintentos y Tasa de Error Elevada',
    subtitle: 'Invocaciones fallidas repetitivas disparando la duración facturada (GB-segundo)',
    severity: 'Crítica',
    triggerRule: 'service contiene "lambda" y error_rate_pct promedio >= 18%',
    wasteFormula: 'cost_usd × min(75%, error_rate_pct / 100)',
    description:
      'En invocaciones asíncronas o disparos desde SQS/Kinesis/Streams, una función Lambda que falla por timeout o error de código se reintenta automáticamente múltiples veces. Si el fallo es determinista, cada evento genera 3x o más ejecuciones hasta consumir el timeout completo.',
    rootCauses: [
      'Falta de Dead Letter Queue (DLQ) o OnFailure Destination con MaximumRetryAttempts limitado.',
      'Timeouts demasiado altos (ej. 300s–900s) esperando respuestas de APIs caídas o pools de BD saturados.',
      'Memoria sobre-provisionada o sub-provisionada provocando ejecuciones lentas y caras.',
    ],
    remediationSteps: [
      'Configurar MaximumRetryAttempts=1 o 2 y enviar fallos persistentes a SQS DLQ.',
      'Ajustar BatchItemFailures en event source mappings de SQS/DynamoDB para no re-procesar lotes completos.',
      'Ejecutar AWS Lambda Power Tuning para encontrar la relación óptima de memoria vs duración.',
    ],
    awsCliExample: 'aws lambda put-function-event-invoke-config --function-name mi-funcion --maximum-retry-attempts 1',
    relatedColumns: ['error_rate_pct', 'requests_count', 'cost_usd'],
    keywords: ['lambda', 'serverless', 'reintentos', 'retry', 'error_rate', 'dlq', 'timeout'],
  },
  {
    id: 'leak-cloudwatch',
    category: 'LEAKS',
    badge: '9. CloudWatch Logs',
    title: 'Amazon CloudWatch Logs — Ingesta Debug Masiva Sin Retención',
    subtitle: 'Log Groups almacenando gigabytes históricos en nivel DEBUG con retención "Never Expire"',
    severity: 'Media',
    triggerRule: 'service contiene "cloudwatch" y (resource_type contiene "NoRetention" o network_gb_out promedio >= 25 GB)',
    wasteFormula: '55% del costo mensual del Log Group',
    description:
      'Por defecto AWS CloudWatch crea los Log Groups con retención infinita (Never Expire). Combinado con aplicaciones dejando LOG_LEVEL=DEBUG en producción o staging, la ingesta ($0.50/GB) y el almacenamiento acumulado crecen sin techo.',
    rootCauses: [
      'Log Groups creados automáticamente por Lambda o ECS sin definir RetentionInDays.',
      'Trazas DEBUG o payloads JSON completos impresos en cada petición.',
      'Ausencia de exportación fría a S3 o uso de log class Infrequent Access.',
    ],
    remediationSteps: [
      'Establecer retención de 7–14 días en dev/staging y 30–90 días en producción según cumplimiento.',
      'Cambiar el nivel de logging en producción a INFO o WARN.',
      'Evaluar CloudWatch Logs Infrequent Access Class (50% más barata en ingesta) para logs de auditoría.',
    ],
    awsCliExample: 'aws logs put-retention-policy --log-group-name /aws/lambda/api-prod --retention-in-days 14',
    relatedColumns: ['resource_type', 'network_gb_out', 'storage_gb', 'cost_usd'],
    keywords: ['cloudwatch', 'logs', 'retencion', 'noretention', 'debug', 'ingesta'],
  },
  {
    id: 'leak-bedrock',
    category: 'LEAKS',
    badge: '10. Amazon Bedrock',
    title: 'Amazon Bedrock GenAI — Consumo Excesivo en Modelos Premium Sin Routing',
    subtitle: 'Uso indiscriminado de Claude Sonnet / Opus para tareas simples sin caché de prompts',
    severity: 'Crítica',
    triggerRule: 'service contiene "bedrock", modelo premium (Sonnet / Opus) y tokens_used acumulado por encima del umbral base',
    wasteFormula: '58% del costo mensual del endpoint Bedrock recuperable con Model Routing + Prompt Caching',
    description:
      'Enviar prompts largos repetitivos, clasificación simple o extracción básica directamente a modelos frontier como Claude 3.5 Sonnet o Claude Opus multiplica por 5x a 15x el gasto por millón de tokens frente a modelos ligeros como Claude 3.5 Haiku o Amazon Nova Micro.',
    rootCauses: [
      'Ausencia de Model Routing inteligente según complejidad de la consulta.',
      'Prompts de sistema extensos y contexto RAG re-enviados idénticos sin Prompt Caching.',
      'Loops de agentes o falta de límites de max_tokens por usuario/sesión.',
    ],
    remediationSteps: [
      'Enrutar tareas de clasificación, extracción y resúmenes cortos a Claude 3.5 Haiku / Amazon Nova Lite.',
      'Habilitar Prompt Caching en Bedrock para reducir hasta 90% el costo de tokens de entrada repetidos.',
      'Implementar cuotas por tenant/equipo y caché semántico para preguntas frecuentes.',
    ],
    awsCliExample: 'aws bedrock list-foundation-models --by-provider Anthropic --query "modelSummaries[*].modelId"',
    relatedColumns: ['resource_type', 'tokens_used', 'requests_count', 'cost_usd'],
    keywords: ['bedrock', 'genai', 'ia', 'tokens', 'sonnet', 'opus', 'haiku', 'routing', 'caching'],
  },

  // =========================================================================
  // 2. DICCIONARIO DE COLUMNAS DEL CSV (ESQUEMA FOCUS 23 COLUMNAS)
  // =========================================================================
  {
    id: 'col-cost-env',
    category: 'CSV_COLUMNS',
    badge: 'Finanzas & Contexto',
    title: 'cost_usd, environment & owner_tag',
    subtitle: 'Columnas financieras y de gobierno organizacional en cada registro',
    severity: 'Informativa',
    description:
      'Permiten al motor cruzar cuánto cuesta cada línea diaria, si pertenece a un entorno no productivo (dev, staging, qa vs prod) y qué equipo o responsable responde por el recurso.',
    rootCauses: [
      'cost_usd en 0 o negativo distorsiona promedios; debe reflejar gasto neto en dólares USD.',
      'owner_tag vacío es interpretado automáticamente como "untagged" (sin gobierno).',
      'environment determina si aplican reglas de ociosidad nocturna (dev/staging/qa).',
    ],
    remediationSteps: [
      'Asegurar que todo recurso provisionado incluya un owner_tag válido (ej. team-platform, team-data).',
      'Mantener consistencia en environment: prod, staging, dev o qa.',
    ],
    relatedColumns: ['cost_usd', 'environment', 'owner_tag', 'account_id', 'region'],
    keywords: ['cost_usd', 'environment', 'owner_tag', 'columnas', 'csv', 'focus'],
  },
  {
    id: 'col-compute-idle',
    category: 'CSV_COLUMNS',
    badge: 'Telemetría Cómputo',
    title: 'avg_cpu_pct, p95_cpu_pct, avg_memory_pct, idle_hours & auto_stop_enabled',
    subtitle: 'Métricas de utilización real para detectar desperdicio por ociosidad',
    severity: 'Informativa',
    description:
      'Miden qué tanto trabajo real ejecutó una instancia EC2 o base de datos RDS durante el día. Un avg_cpu_pct < 12% acompañado de idle_hours >= 12 y auto_stop_enabled=false es la señal clásica de servidor sobredimensionado encendido 24/7.',
    rootCauses: [
      'Valores de CPU promedio bajos (<12%) con p95 también bajo indican exceso de vCPUs.',
      'idle_hours altos (>=12h) reflejan horarios nocturnos y fines de semana sin apagado automático.',
    ],
    remediationSteps: [
      'En entornos dev/qa saludables, apuntar a idle_hours <= 4 y auto_stop_enabled = true.',
      'En producción o dev activo, buscar avg_cpu_pct entre 35% y 70% mediante rightsizing.',
    ],
    relatedColumns: ['avg_cpu_pct', 'p95_cpu_pct', 'avg_memory_pct', 'idle_hours', 'auto_stop_enabled'],
    keywords: ['cpu', 'memory', 'idle_hours', 'auto_stop_enabled', 'telemetria', 'csv'],
  },
  {
    id: 'col-net-serverless-ai',
    category: 'CSV_COLUMNS',
    badge: 'Red, Serverless & IA',
    title: 'network_gb_out, requests_count, error_rate_pct, storage_gb & tokens_used',
    subtitle: 'Contadores de consumo específicos para NAT, S3, ELB, Lambda, CloudWatch y Bedrock',
    severity: 'Informativa',
    description:
      'Cada servicio AWS expresa su fuga en una dimensión distinta: GB salientes en NAT/Logs, peticiones y % de error en ELB/Lambda, GB almacenados en EBS/S3 y millones de tokens consumidos en Amazon Bedrock.',
    rootCauses: [
      'network_gb_out >= 180 GB en NAT Gateway indica tráfico sin VPC Endpoint.',
      'requests_count = 0 en ELB evidencia balanceadores sin uso.',
      'error_rate_pct >= 18% en Lambda delata loops de reintentos.',
      'tokens_used elevado en modelos Sonnet/Opus señala falta de Model Routing.',
    ],
    remediationSteps: [
      'Monitorizar estas métricas diariamente dentro de la ventana de 30 días de cada CSV.',
    ],
    relatedColumns: ['network_gb_out', 'requests_count', 'error_rate_pct', 'storage_gb', 'tokens_used'],
    keywords: ['network_gb_out', 'requests_count', 'error_rate_pct', 'storage_gb', 'tokens_used', 'csv'],
  },
  {
    id: 'col-state-type',
    category: 'CSV_COLUMNS',
    badge: 'Identidad & Estado',
    title: 'state, resource_type, service, resource_id & date',
    subtitle: 'Llaves de correlación multi-fuente y ciclo de vida del recurso',
    severity: 'Informativa',
    description:
      'El motor agrupa las filas por (fuente + resource_id) y construye la serie temporal diaria usando date (YYYY-MM-DD). Los campos state (running, in-use, unattached, unused) y resource_type (gp3, Standard-NoLifecycle, Intelligent-Tiering, Retention-14d, claude-3-5-haiku) determinan la eficiencia de configuración.',
    rootCauses: [
      'state = unattached o unused activa detección inmediata de Recurso Zombi (score 92).',
      'resource_type con sufijos NoLifecycle o NoRetention marca ausencia de buenas prácticas FinOps.',
    ],
    remediationSteps: [
      'Mantener formatos ISO YYYY-MM-DD en date e IDs únicos consistentes por recurso.',
    ],
    relatedColumns: ['record_id', 'date', 'account_id', 'region', 'service', 'resource_id', 'resource_type', 'state'],
    keywords: ['state', 'resource_type', 'service', 'resource_id', 'date', 'unattached', 'unused'],
  },

  // =========================================================================
  // 3. CONCEPTOS FINOPS & MOTOR ESTADÍSTICO
  // =========================================================================
  {
    id: 'concept-mad',
    category: 'FINOPS_CONCEPTS',
    badge: 'Estadística Robusta',
    title: 'Mediana + MAD (Z-Score Robusto de Anomalías Diarias)',
    subtitle: 'Cómo detecta el Radar picos anormales de gasto diario sin sesgo por outliers',
    severity: 'Informativa',
    triggerRule: 'zRobust = 0.6745 × (gasto_día - mediana) / MAD >= 1.5  O  gasto_día > mediana × 1.18',
    description:
      'A diferencia de la media y desviación estándar clásicas (que se distorsionan cuando hay un solo día con un pico extremo), la Mediana y el MAD (Median Absolute Deviation) miden el comportamiento habitual real del mes y marcan en rojo únicamente los días con desviación estadísticamente anómala.',
    rootCauses: [
      'Un despliegue con bucle infinito, ataque DDoS o carga masiva en Bedrock eleva el gasto de un día muy por encima del 18% de la mediana mensual.',
    ],
    remediationSteps: [
      'Cruzar los días marcados en rojo en la gráfica de Tendencia Diaria con la tabla de Recursos Anómalos y el Log de cambios/deploys de esa fecha.',
    ],
    keywords: ['mediana', 'mad', 'zscore', 'anomalia diaria', 'pico', 'spike', 'estadistica'],
  },
  {
    id: 'concept-score',
    category: 'FINOPS_CONCEPTS',
    badge: 'Priorización',
    title: 'Anomaly Score (0–100) y Categorías de Desperdicio FinOps',
    subtitle: 'Cómo se priorizan y agrupan las fugas en los 4 cuadrantes ejecutivos',
    severity: 'Informativa',
    triggerRule: 'Un recurso se marca como anómalo cuando activa al menos una regla y alcanza score >= 35',
    wasteFormula: 'Suma de estimatedWasteUsd agrupada en 4 categorías: Ociosidad 24/7, Red/Serverless/Logs, GenAI Bedrock y Zombis/Untagged',
    description:
      'Cada recurso correlacionado recibe un puntaje de 0 a 100 según la severidad de su regla (Zombis 92, Lambda 88, NAT 86, Bedrock 84, EC2/RDS 80–95, CloudWatch 78, S3 70, CUR 62) más +8 si carece de owner_tag.',
    rootCauses: [
      'Permite atacar primero el 20% de recursos que generan el 80% del desperdicio financiero.',
    ],
    remediationSteps: [
      'En el Radar, marcar cada hallazgo como "En curso" o "Resuelto" para dar trazabilidad al ahorro recuperado.',
    ],
    keywords: ['score', 'anomaly score', 'categorias', 'priorizacion', 'ahorro', 'anualizado'],
  },
  {
    id: 'concept-budget-thresholds',
    category: 'FINOPS_CONCEPTS',
    badge: 'Control Presupuestal',
    title: 'Presupuesto Cloud, Umbrales (80% / 100%) y Ahorro Anualizado',
    subtitle: 'Conexión entre el Radar de Fugas y el módulo de Presupuesto Cloud',
    severity: 'Informativa',
    wasteFormula: 'Ahorro Anualizado = Desperdicio Mensual Detectado × 12 meses',
    description:
      'Al configurar el presupuesto mensual en el Onboarding según el tamaño de la organización (Freelancer, Empresa Chica, Mediana o Grande), el sistema compara el gasto acumulado de tus fuentes contra el umbral Preventivo (ej. 80%) y el umbral Crítico (100%) para proyectar si cerrarás el mes en Óptimo, Warning o Crítico.',
    rootCauses: [
      'Un presupuesto sin alertas tempranas hace que los equipos descubran el sobregasto cuando llega la factura cerrada a fin de mes.',
    ],
    remediationSteps: [
      'Ajustar tu presupuesto mensual y servicios activos en "Configurar budget y servicios" acorde al perfil real de tu empresa.',
      'Mantener el consumo real por debajo del 80% del budget y el % de desperdicio por debajo del 10%.',
    ],
    keywords: ['budget', 'presupuesto', 'umbral', 'warning', 'critico', 'ahorro anualizado', 'onboarding'],
  },
];

export function getGlossaryEntries(lang: AppLanguage): GlossaryEntry[] {
  return lang === 'en' ? GLOSSARY_ENTRIES_EN : GLOSSARY_ENTRIES;
}
