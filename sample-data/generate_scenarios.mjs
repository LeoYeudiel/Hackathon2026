import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCENARIOS_ROOT = path.join(__dirname, 'scenarios');

const CSV_HEADER = [
  'record_id',
  'date',
  'account_id',
  'region',
  'environment',
  'service',
  'resource_id',
  'resource_type',
  'owner_tag',
  'state',
  'usage_type',
  'usage_quantity',
  'cost_usd',
  'avg_cpu_pct',
  'p95_cpu_pct',
  'avg_memory_pct',
  'network_gb_out',
  'requests_count',
  'error_rate_pct',
  'idle_hours',
  'storage_gb',
  'tokens_used',
  'auto_stop_enabled',
].join(',');

const DATES = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 10, 12 + i)); // 2026-11-12 .. 2026-12-11
  return d.toISOString().slice(0, 10);
});

const SOURCE_META = {
  CLOUD_BILLING_CUR: {
    fileName: '01_aws_billing_cur.csv',
    serviceName: 'AWS Billing CUR',
    defaultWeight: 0.14,
  },
  EC2_COMPUTE: {
    fileName: '02_ec2_compute.csv',
    serviceName: 'Amazon EC2',
    defaultWeight: 0.22,
  },
  RDS_DATABASES: {
    fileName: '03_rds_databases.csv',
    serviceName: 'Amazon RDS',
    defaultWeight: 0.17,
  },
  EBS_STORAGE: {
    fileName: '04_ebs_storage.csv',
    serviceName: 'Amazon EBS',
    defaultWeight: 0.06,
  },
  S3_OBJECTS: {
    fileName: '05_s3_objects.csv',
    serviceName: 'Amazon S3',
    defaultWeight: 0.07,
  },
  VPC_NAT_TRANSFER: {
    fileName: '06_vpc_nat_transfer.csv',
    serviceName: 'NAT Gateway',
    defaultWeight: 0.09,
  },
  ELB_EIP_NETWORK: {
    fileName: '07_elb_eip_network.csv',
    serviceName: 'ELB',
    defaultWeight: 0.05,
  },
  LAMBDA_SERVERLESS: {
    fileName: '08_lambda_serverless.csv',
    serviceName: 'Lambda',
    defaultWeight: 0.07,
  },
  CLOUDWATCH_LOGS: {
    fileName: '09_cloudwatch_logs.csv',
    serviceName: 'CloudWatch',
    defaultWeight: 0.05,
  },
  BEDROCK_GENAI: {
    fileName: '10_bedrock_genai.csv',
    serviceName: 'Amazon Bedrock',
    defaultWeight: 0.12,
  },
};

const ENTITIES = [
  {
    id: 'empresa-grande',
    label: 'Empresa Grande (Enterprise)',
    accountId: '998123450001',
    regions: ['us-east-1', 'us-east-2', 'eu-west-1'],
    owners: ['team-platform', 'team-payments', 'team-core-data', 'team-ai-ops', 'team-sre'],
    rowsPerFile: 300,
    onboarding: {
      costCenter: 'Corporativo Cloud AWS • FinOps Enterprise',
      amountUsd: 180000,
      frequency: 'Mensual',
      nextResetDay: 1,
      warningThresholdPct: 80,
      criticalThresholdPct: 100,
      selectedSources: [
        'CLOUD_BILLING_CUR',
        'EC2_COMPUTE',
        'RDS_DATABASES',
        'EBS_STORAGE',
        'S3_OBJECTS',
        'VPC_NAT_TRANSFER',
        'ELB_EIP_NETWORK',
        'LAMBDA_SERVERLESS',
        'CLOUDWATCH_LOGS',
        'BEDROCK_GENAI',
      ],
    },
    targets: {
      '01-critico': 245000,
      '02-usual': 159000,
      '03-saludable': 121000,
    },
  },
  {
    id: 'empresa-mediana',
    label: 'Empresa Mediana (Scale-up)',
    accountId: '664210980042',
    regions: ['us-east-1', 'us-east-2'],
    owners: ['team-backend', 'team-data', 'team-ml', 'team-devops'],
    rowsPerFile: 210,
    onboarding: {
      costCenter: 'Tecnología & Producto • Scale-up AWS',
      amountUsd: 42000,
      frequency: 'Mensual',
      nextResetDay: 1,
      warningThresholdPct: 80,
      criticalThresholdPct: 100,
      selectedSources: [
        'CLOUD_BILLING_CUR',
        'EC2_COMPUTE',
        'RDS_DATABASES',
        'EBS_STORAGE',
        'S3_OBJECTS',
        'VPC_NAT_TRANSFER',
        'BEDROCK_GENAI',
      ],
    },
    targets: {
      '01-critico': 57500,
      '02-usual': 37200,
      '03-saludable': 28500,
    },
  },
  {
    id: 'empresa-chica',
    label: 'Empresa Chica (Startup / PyME)',
    accountId: '331904420015',
    regions: ['us-east-2'],
    owners: ['team-core', 'team-fullstack', 'cto-infra'],
    rowsPerFile: 150,
    onboarding: {
      costCenter: 'Startup Core • Infraestructura AWS',
      amountUsd: 8500,
      frequency: 'Mensual',
      nextResetDay: 1,
      warningThresholdPct: 80,
      criticalThresholdPct: 100,
      selectedSources: [
        'CLOUD_BILLING_CUR',
        'EC2_COMPUTE',
        'RDS_DATABASES',
        'S3_OBJECTS',
        'CLOUDWATCH_LOGS',
      ],
    },
    targets: {
      '01-critico': 11600,
      '02-usual': 7450,
      '03-saludable': 5750,
    },
  },
  {
    id: 'freelancer',
    label: 'Freelancer / Consultor Independiente',
    accountId: '110482910007',
    regions: ['us-east-2'],
    owners: ['freelance-main', 'client-portal'],
    rowsPerFile: 90,
    onboarding: {
      costCenter: 'Proyectos Freelance • Cuenta Personal AWS',
      amountUsd: 650,
      frequency: 'Mensual',
      nextResetDay: 1,
      warningThresholdPct: 75,
      criticalThresholdPct: 95,
      selectedSources: [
        'CLOUD_BILLING_CUR',
        'EC2_COMPUTE',
        'S3_OBJECTS',
        'LAMBDA_SERVERLESS',
      ],
    },
    targets: {
      '01-critico': 890,
      '02-usual': 545,
      '03-saludable': 420,
    },
  },
];

const CASES = [
  {
    id: '01-critico',
    label: 'Crítico — Todo está mal (Fugas severas y presupuesto excedido)',
    expectedBudgetStatus: 'Crítico (>= 100%)',
    expectedWasteRangePct: '45% - 65%',
    description:
      'Presupuesto rebasado (>130%), picos diarios extremos (MAD), instancias dev/staging ociosas 24/7, volúmenes zombis unattached, buckets sin Lifecycle, tráfico masivo NAT/Logs, errores Lambda y consumo elevado de Claude Sonnet con alto gasto untagged.',
  },
  {
    id: '02-usual',
    label: 'Usual — Problemática razonable (Desperdicio moderado FinOps)',
    expectedBudgetStatus: 'Warning (>= 80%)',
    expectedWasteRangePct: '15% - 28%',
    description:
      'Consumo dentro del presupuesto mensual pero disparando alerta temprana (83%–90%). Presenta focos realistas de mejora: algunos recursos dev ociosos, parte de S3/Logs sin políticas automáticas y ~10% sin etiquetas.',
  },
  {
    id: '03-saludable',
    label: 'Saludable — Operación óptima (0 fugas y 0 anomalías)',
    expectedBudgetStatus: 'Óptimo (< 75%)',
    expectedWasteRangePct: '0%',
    description:
      'Gasto estable día a día (0 picos MAD), 100% etiquetado con owner_tag, entornos dev con auto_stop_enabled=true, EBS gp3 activos, S3 Intelligent-Tiering, VPC Endpoints en NAT, CloudWatch Retention-14d, Lambda <1% error y Bedrock en Haiku.',
  },
];

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

// Smooth +/-3.5% deterministic daily factor so MAD stays ~0.032 and Z_robust <= 0.85 (<1.5)
const HEALTHY_DAILY_OFFSETS = [
  -0.034, 0.033, -0.032, 0.035, -0.031, 0.032, -0.035, 0.034, -0.028, 0.029,
  -0.033, 0.031, -0.034, 0.036, -0.032, 0.025, -0.026, 0.033, -0.035, 0.032,
  -0.018, 0.019, -0.033, 0.034, -0.032, 0.031, -0.012, 0.014, -0.034, 0.035,
];

function getDailyMultiplier(caseId, dayIdx) {
  if (caseId === '03-saludable') {
    return 1.0 + HEALTHY_DAILY_OFFSETS[dayIdx % HEALTHY_DAILY_OFFSETS.length];
  }
  if (caseId === '01-critico') {
    // 5 massive multi-day spikes to trigger Mediana + MAD clearly
    if ([4, 11, 18, 23, 27].includes(dayIdx)) {
      return 2.35;
    }
    if ([5, 19].includes(dayIdx)) {
      return 1.65;
    }
    return 0.92 + (dayIdx % 3) * 0.04;
  }
  // 02-usual: 2 moderate spikes
  if (dayIdx === 9 || dayIdx === 21) {
    return 1.48;
  }
  return 0.96 + (dayIdx % 4) * 0.02;
}

function getLeakProbability(caseId) {
  if (caseId === '01-critico') return 0.72;
  if (caseId === '02-usual') return 0.28;
  return 0.0;
}

function getUntaggedProbability(caseId) {
  if (caseId === '01-critico') return 0.34;
  if (caseId === '02-usual') return 0.12;
  return 0.0;
}

function computeSourceAllocations(selectedSources, totalTargetUsd) {
  const sumWeights = selectedSources.reduce((acc, s) => acc + SOURCE_META[s].defaultWeight, 0);
  const map = {};
  for (const s of selectedSources) {
    map[s] = totalTargetUsd * (SOURCE_META[s].defaultWeight / sumWeights);
  }
  return map;
}

function buildResourceCatalog(entity, sourceType, caseId, rng) {
  const perDay = Math.max(2, Math.floor(entity.rowsPerFile / DATES.length));
  const leakProb = getLeakProbability(caseId);
  const untagProb = getUntaggedProbability(caseId);

  const slots = [];
  for (let i = 0; i < perDay; i++) {
    const isLeaky = caseId === '01-critico'
      ? i < Math.max(1, Math.round(perDay * leakProb))
      : caseId === '02-usual'
        ? i < Math.max(1, Math.round(perDay * leakProb))
        : false;

    const isUntagged = caseId === '03-saludable'
      ? false
      : caseId === '01-critico'
        ? i % 3 === 0 || (isLeaky && rng() < untagProb)
        : isLeaky && rng() < untagProb;

    const ownerTag = isUntagged ? '' : entity.owners[i % entity.owners.length];
    const region = entity.regions[i % entity.regions.length];

    let env = 'prod';
    if (isLeaky && (sourceType === 'EC2_COMPUTE' || sourceType === 'RDS_DATABASES')) {
      env = ['dev', 'staging', 'qa'][i % 3];
    } else if (i % 3 === 1) {
      env = 'staging';
    } else if (i % 3 === 2) {
      env = 'dev';
    }

    const prefix = entity.id.replace('empresa-', 'emp-');
    const resourceId = `${prefix}-${sourceType.toLowerCase().slice(0, 7)}-${caseId.slice(0, 2)}-${String(i + 1).padStart(2, '0')}`;

    slots.push({
      slotIndex: i,
      isLeaky,
      ownerTag,
      region,
      env,
      resourceId,
    });
  }
  return slots;
}

function buildRowMetrics(sourceType, slot, caseId, baseRowCost, dayMultiplier, dayIdx, rowSeq, rng) {
  let cost = round2(Math.max(0.05, baseRowCost * dayMultiplier));
  const date = DATES[dayIdx];
  const service = SOURCE_META[sourceType].serviceName;
  const leaky = slot.isLeaky;

  let resourceType = 'standard';
  let state = 'active';
  let usageType = 'Usage-Hours';
  let usageQty = round2(randRange(rng, 10, 24));
  let avgCpu = 0;
  let p95Cpu = 0;
  let avgMem = 0;
  let netGb = 0;
  let reqCount = 0;
  let errPct = 0;
  let idleHours = 0;
  let storageGb = 0;
  let tokensUsed = 0;
  let autoStop = true;

  switch (sourceType) {
    case 'CLOUD_BILLING_CUR': {
      resourceType = leaky ? 'CrossRegion-Unassigned' : 'CUR-Consolidated-Line';
      state = 'active';
      usageType = 'Account-LineItem';
      usageQty = 24;
      if (leaky) {
        netGb = round2(randRange(rng, 140, 260));
        tokensUsed = caseId === '01-critico' ? Math.round(randRange(rng, 160000, 320000)) : 0;
      } else {
        netGb = round2(randRange(rng, 5, 28));
        tokensUsed = 0;
      }
      break;
    }

    case 'EC2_COMPUTE': {
      resourceType = leaky ? 'm5.2xlarge' : (slot.env === 'prod' ? 'm6i.large' : 't4g.medium');
      state = 'running';
      usageType = 'BoxUsage';
      usageQty = 24;
      if (leaky) {
        avgCpu = round2(randRange(rng, 2.2, 8.8));
        p95Cpu = round2(avgCpu + randRange(rng, 4, 9));
        avgMem = round2(randRange(rng, 9, 22));
        idleHours = caseId === '01-critico' ? Math.round(randRange(rng, 17, 23)) : Math.round(randRange(rng, 13, 18));
        autoStop = false;
      } else {
        avgCpu = round2(randRange(rng, 42, 68));
        p95Cpu = round2(Math.min(92, avgCpu + randRange(rng, 12, 20)));
        avgMem = round2(randRange(rng, 45, 74));
        idleHours = slot.env === 'prod' ? Math.round(randRange(rng, 0, 2)) : Math.round(randRange(rng, 1, 4));
        autoStop = true;
      }
      break;
    }

    case 'RDS_DATABASES': {
      resourceType = leaky ? 'db.r5.2xlarge' : (slot.env === 'prod' ? 'db.r6g.large' : 'db.t4g.medium');
      state = 'available';
      usageType = 'InstanceUsage';
      usageQty = 24;
      if (leaky) {
        avgCpu = round2(randRange(rng, 3.0, 9.5));
        p95Cpu = round2(avgCpu + randRange(rng, 3, 10));
        avgMem = round2(randRange(rng, 14, 28));
        idleHours = caseId === '01-critico' ? Math.round(randRange(rng, 16, 22)) : Math.round(randRange(rng, 13, 17));
        autoStop = false;
      } else {
        avgCpu = round2(randRange(rng, 38, 66));
        p95Cpu = round2(Math.min(89, avgCpu + randRange(rng, 14, 21)));
        avgMem = round2(randRange(rng, 48, 76));
        idleHours = Math.round(randRange(rng, 0, 3));
        autoStop = true;
      }
      break;
    }

    case 'EBS_STORAGE': {
      resourceType = leaky ? 'gp2-legacy' : 'gp3';
      state = leaky ? 'unattached' : 'in-use';
      usageType = 'EBS:VolumeUsage';
      storageGb = Math.round(randRange(rng, 150, 2500));
      usageQty = storageGb;
      break;
    }

    case 'S3_OBJECTS': {
      resourceType = leaky ? 'Standard-NoLifecycle' : 'Intelligent-Tiering';
      state = 'active';
      usageType = 'TimedStorage-ByteHrs';
      storageGb = Math.round(randRange(rng, 250, 12000));
      usageQty = storageGb;
      reqCount = leaky ? Math.round(randRange(rng, 10, 120)) : Math.round(randRange(rng, 5000, 35000));
      break;
    }

    case 'VPC_NAT_TRANSFER': {
      resourceType = leaky ? 'nat-gateway-public' : 'nat-gateway-vpce';
      state = 'available';
      usageType = 'NatGateway-Bytes';
      if (leaky) {
        // Ensure cost >= netGb * 0.05 so waste ratio (netGb * 0.045 * 0.72) stays well within <= 72% of cost
        const maxAffordableGb = Math.max(195, (cost / 0.055));
        netGb = round2(Math.min(maxAffordableGb, randRange(rng, 220, 620)));
        if (cost < netGb * 0.055) {
          cost = round2(netGb * 0.055);
        }
      } else {
        netGb = round2(randRange(rng, 15, 75));
      }
      usageQty = netGb;
      break;
    }

    case 'ELB_EIP_NETWORK': {
      resourceType = leaky ? 'application-lb-idle' : 'application-lb-v2';
      state = leaky ? 'unused' : 'active';
      usageType = 'LoadBalancerUsage';
      reqCount = leaky ? 0 : Math.round(randRange(rng, 45000, 180000));
      usageQty = 24;
      break;
    }

    case 'LAMBDA_SERVERLESS': {
      resourceType = leaky ? 'lambda-2048mb-retry' : 'lambda-512mb-arm64';
      state = 'active';
      usageType = 'AWS-Lambda-GB-Second';
      reqCount = Math.round(randRange(rng, 20000, 280000));
      errPct = leaky
        ? round2(caseId === '01-critico' ? randRange(rng, 42, 68) : randRange(rng, 22, 36))
        : round2(randRange(rng, 0.1, 1.4));
      usageQty = round2(reqCount * 0.25);
      break;
    }

    case 'CLOUDWATCH_LOGS': {
      resourceType = leaky ? 'Debug-NoRetention' : 'Retention-14d';
      state = 'active';
      usageType = 'DataProcessing-Bytes';
      netGb = leaky ? round2(randRange(rng, 32, 95)) : round2(randRange(rng, 2, 10));
      storageGb = Math.round(netGb * 18);
      usageQty = netGb;
      break;
    }

    case 'BEDROCK_GENAI': {
      resourceType = leaky ? 'anthropic.claude-3-5-sonnet' : 'anthropic.claude-3-5-haiku';
      state = 'active';
      usageType = 'OnDemand-Tokens';
      reqCount = Math.round(randRange(rng, 4000, 28000));
      // Notice RadarCorrelationService checks: tokensSum > 1_000_000 * max(1, samples/3)
      // If each leaky row emits >= 1_300_000 tokens, average > 333k/row is easily beaten regardless of sample count!
      tokensUsed = leaky
        ? Math.round(caseId === '01-critico' ? randRange(rng, 1450000, 2600000) : randRange(rng, 1150000, 1650000))
        : Math.round(randRange(rng, 120000, 340000));
      usageQty = tokensUsed;
      break;
    }
  }

  return {
    row: [
      `REC-${sourceType.slice(0, 4)}-${String(rowSeq).padStart(5, '0')}`,
      date,
      slot.region === 'eu-west-1' ? `${slot.resourceId.slice(0, 3)}-eu` : slot.ownerTag || 'untagged',
      slot.region,
      slot.env,
      service,
      slot.resourceId,
      resourceType,
      slot.ownerTag,
      state,
      usageType,
      usageQty,
      cost,
      avgCpu,
      p95Cpu,
      avgMem,
      netGb,
      reqCount,
      errPct,
      idleHours,
      storageGb,
      tokensUsed,
      autoStop ? 'true' : 'false',
    ],
    cost,
  };
}

function fixAccountIdInRow(row, accountId) {
  row[2] = accountId;
  return row.join(',');
}

function generateAll() {
  fs.mkdirSync(SCENARIOS_ROOT, { recursive: true });
  const summaryRows = [];

  for (let eIdx = 0; eIdx < ENTITIES.length; eIdx++) {
    const entity = ENTITIES[eIdx];

    for (let cIdx = 0; cIdx < CASES.length; cIdx++) {
      const caseDef = CASES[cIdx];
      const rng = createRng((eIdx + 1) * 10000 + (cIdx + 1) * 777);
      const scenarioDir = path.join(SCENARIOS_ROOT, entity.id, caseDef.id);
      fs.mkdirSync(scenarioDir, { recursive: true });

      const totalTargetUsd = entity.targets[caseDef.id];
      const allocations = computeSourceAllocations(entity.onboarding.selectedSources, totalTargetUsd);
      const generatedFiles = [];
      let totalScenarioSpendUsd = 0;
      let totalScenarioRows = 0;

      for (const sourceType of entity.onboarding.selectedSources) {
        const meta = SOURCE_META[sourceType];
        const slots = buildResourceCatalog(entity, sourceType, caseDef.id, rng);
        const totalRowsForFile = slots.length * DATES.length;
        const sourceTargetUsd = allocations[sourceType];
        const baseRowCost = sourceTargetUsd / totalRowsForFile;

        const lines = [CSV_HEADER];
        let rowSeq = 1;
        let fileSpend = 0;

        for (let dIdx = 0; dIdx < DATES.length; dIdx++) {
          const dayMult = getDailyMultiplier(caseDef.id, dIdx);
          for (const slot of slots) {
            const { row, cost } = buildRowMetrics(
              sourceType,
              slot,
              caseDef.id,
              baseRowCost,
              dayMult,
              dIdx,
              rowSeq++,
              rng,
            );
            fileSpend += cost;
            totalScenarioRows++;
            lines.push(fixAccountIdInRow(row, entity.accountId));
          }
        }

        totalScenarioSpendUsd = round2(totalScenarioSpendUsd + fileSpend);
        fs.writeFileSync(path.join(scenarioDir, meta.fileName), `${lines.join('\n')}\n`, 'utf8');
        generatedFiles.push(meta.fileName);
      }

      const utilPct = round2((totalScenarioSpendUsd / entity.onboarding.amountUsd) * 100);
      const configPayload = {
        entity: entity.id,
        entityLabel: entity.label,
        caseProfile: caseDef.id,
        caseLabel: caseDef.label,
        onboardingConfig: entity.onboarding,
        files: generatedFiles,
        totalRecords: totalScenarioRows,
        expectedOutcome: {
          totalSpendUsd: totalScenarioSpendUsd,
          budgetUtilizationPct: utilPct,
          expectedBudgetStatus: caseDef.expectedBudgetStatus,
          expectedWasteRangePct: caseDef.expectedWasteRangePct,
          description: caseDef.description,
        },
      };

      fs.writeFileSync(
        path.join(scenarioDir, 'config-budget.json'),
        `${JSON.stringify(configPayload, null, 2)}\n`,
        'utf8',
      );

      summaryRows.push({
        entity: entity.id,
        entityLabel: entity.label,
        caseProfile: caseDef.id,
        budgetUsd: entity.onboarding.amountUsd,
        warningPct: entity.onboarding.warningThresholdPct,
        criticalPct: entity.onboarding.criticalThresholdPct,
        servicesCount: entity.onboarding.selectedSources.length,
        spendUsd: totalScenarioSpendUsd,
        utilPct,
        expectedWasteRangePct: caseDef.expectedWasteRangePct,
        expectedBudgetStatus: caseDef.expectedBudgetStatus,
      });
    }
  }

  const readmeLines = [
    '# Escenarios de Prueba Multi-Perfil FinOps (4 Entidades × 3 Casos)',
    '',
    'Cada carpeta contiene únicamente los CSVs de los servicios contemplados por esa entidad más un archivo `config-budget.json` con la configuración exacta de **Presupuesto y Servicios** para ingresar en `/app/onboarding`.',
    '',
    '## Resumen de Perfiles y Budgets Recomendados',
    '',
    '| Entidad | Caso | Budget Mensual | Umbrales | Servicios | Gasto CSV Total | Uso Budget | Estado Esperado | Desperdicio Esperado |',
    '|---|---|---:|---:|---:|---:|---:|---|---|',
    ...summaryRows.map(
      (r) =>
        `| \`${r.entity}\` | \`${r.caseProfile}\` | $${r.budgetUsd.toLocaleString('en-US')} USD | ${r.warningPct}% / ${r.criticalPct}% | ${r.servicesCount} | $${r.spendUsd.toLocaleString('en-US')} USD | ${r.utilPct}% | ${r.expectedBudgetStatus} | ${r.expectedWasteRangePct} |`,
    ),
    '',
    '## Cómo Probar en la Aplicación',
    '1. Inicia sesión y entra a `/app/onboarding` (o **Configurar budget y servicios**).',
    '2. Captura el **Budget Mensual**, **Centro de Costos**, **Umbrales** y marca exactamente los **Servicios AWS** indicados en `config-budget.json`.',
    '3. Ve al **Radar de Fugas** (`/app/radar`) y sube los CSVs de la carpeta correspondiente (`01-critico`, `02-usual` o `03-saludable`).',
    '4. Haz clic en **Ejecutar análisis** y compara el diagnóstico en Radar y en **Presupuesto Cloud** (`/app/finance`).',
    '',
  ];

  fs.writeFileSync(path.join(SCENARIOS_ROOT, 'README.md'), readmeLines.join('\n'), 'utf8');
  console.log(`Generados 12 escenarios exitosamente en: ${SCENARIOS_ROOT}`);
  console.table(
    summaryRows.map((r) => ({
      entity: r.entity,
      case: r.caseProfile,
      services: r.servicesCount,
      budgetUsd: r.budgetUsd,
      spendUsd: r.spendUsd,
      utilPct: `${r.utilPct}%`,
    })),
  );
}

generateAll();
