import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const args = process.argv.slice(2);
const isCompact = args.includes('--compact');
const outArgIdx = args.indexOf('--out');
const outputDir =
  outArgIdx >= 0 && args[outArgIdx + 1]
    ? path.resolve(args[outArgIdx + 1])
    : isCompact
      ? path.resolve(__dirname, '../backend/src/main/resources/sample-data')
      : __dirname;

const ROWS_PER_FILE = isCompact ? 30 : 100_000;

const HEADER =
  'record_id,date,account_id,region,environment,service,resource_id,resource_type,owner_tag,state,usage_type,usage_quantity,cost_usd,avg_cpu_pct,p95_cpu_pct,avg_memory_pct,network_gb_out,requests_count,error_rate_pct,idle_hours,storage_gb,tokens_used,auto_stop_enabled\n';

const DATES = Array.from({ length: 30 }, (_, i) => {
  const base = new Date(Date.UTC(2026, 10, 12 + i));
  return base.toISOString().slice(0, 10);
});

const ACCOUNTS = ['acct-prod-01', 'acct-dev-02', 'acct-data-03'];
const REGIONS = ['us-east-1', 'us-east-2', 'us-west-2'];
const OWNERS = ['team-platform', 'team-checkout', 'team-data-eng', 'team-ai-core', 'team-payments'];

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

const DATASET_SPECS = [
  {
    file: '01_aws_billing_cur.csv',
    prefix: 'CUR',
    service: 'AWS Billing CUR',
    buildRow: (idx, date, rng) => {
      const servicesPool = ['EC2', 'RDS', 'EBS', 'S3', 'NAT Gateway', 'ELB', 'Lambda', 'CloudWatch', 'Amazon Bedrock'];
      const svc = servicesPool[idx % servicesPool.length];
      const env = idx % 5 === 0 ? 'dev' : idx % 4 === 0 ? 'staging' : 'prod';
      const account = env === 'prod' ? 'acct-prod-01' : env === 'staging' ? 'acct-data-03' : 'acct-dev-02';
      const untagged = idx % 7 === 0;
      const owner = untagged ? '' : OWNERS[idx % OWNERS.length];
      const spike = date >= '2026-12-03' && date <= '2026-12-08' && (svc === 'NAT Gateway' || svc === 'Amazon Bedrock');
      const cost = round2((12 + rng() * 28) * (spike ? 2.45 : 1));
      const cpu = svc === 'EC2' || svc === 'RDS' ? round2(env === 'prod' ? 35 + rng() * 35 : 5 + rng() * 7) : 0;
      return `${account},${REGIONS[idx % REGIONS.length]},${env},${svc},res-${svc.toLowerCase().replace(/[^a-z]/g, '')}-${(idx % 60) + 1},cur-line-item,${owner},active,DailySpend,${round2(1 + rng() * 20)},${cost},${cpu},${round2(cpu * 1.4)},${round2(cpu * 1.1)},${round2(svc === 'NAT Gateway' ? (spike ? 240 : 45) : rng() * 15)},${Math.floor(500 + rng() * 8000)},${round2(rng() * 1.5)},${env === 'prod' ? 2 : 16},${Math.floor(rng() * 100)},${svc === 'Amazon Bedrock' ? Math.floor(150000 + rng() * 300000) : 0},${env === 'prod' ? 'false' : 'false'}`;
    },
  },
  {
    file: '02_ec2_compute.csv',
    prefix: 'EC2',
    service: 'EC2',
    buildRow: (idx, date, rng) => {
      const env = idx % 3 === 0 ? 'prod' : idx % 2 === 0 ? 'staging' : 'dev';
      const isWaste = env !== 'prod' && idx % 4 !== 1;
      const type = isWaste ? (idx % 2 === 0 ? 'm6i.2xlarge' : 'c6i.2xlarge') : 'm6i.large';
      const cpu = round2(isWaste ? 3.5 + rng() * 5.2 : 42 + rng() * 35);
      const p95 = round2(cpu * 1.55);
      const mem = round2(isWaste ? 12 + rng() * 11 : 48 + rng() * 30);
      const idle = isWaste ? Math.floor(16 + rng() * 7) : Math.floor(rng() * 3);
      const cost = round2(isWaste ? 18.4 + rng() * 7.5 : 6.2 + rng() * 4.5);
      const owner = idx % 11 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `${env === 'prod' ? 'acct-prod-01' : 'acct-dev-02'},${REGIONS[idx % REGIONS.length]},${env},EC2,i-0ec2${String((idx % 80) + 1).padStart(4, '0')},${type},${owner},running,BoxUsage:${type},24,${cost},${cpu},${p95},${mem},${round2(1 + rng() * 8)},${isWaste ? Math.floor(rng() * 40) : Math.floor(4000 + rng() * 12000)},${round2(rng() * 0.8)},${idle},0,0,false`;
    },
  },
  {
    file: '03_rds_databases.csv',
    prefix: 'RDS',
    service: 'RDS',
    buildRow: (idx, date, rng) => {
      const env = idx % 3 === 0 ? 'prod' : idx % 2 === 0 ? 'staging' : 'dev';
      const isOversized = env !== 'prod';
      const type = isOversized ? 'db.r6g.2xlarge' : 'db.m6g.large';
      const cpu = round2(isOversized ? 4.1 + rng() * 4.8 : 38 + rng() * 32);
      const p95 = round2(cpu * 1.6);
      const mem = round2(isOversized ? 14 + rng() * 10 : 55 + rng() * 25);
      const idle = isOversized ? Math.floor(15 + rng() * 8) : 1;
      const cost = round2(isOversized ? 26.5 + rng() * 8.0 : 9.8 + rng() * 4.2);
      const owner = idx % 13 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `${env === 'prod' ? 'acct-prod-01' : 'acct-dev-02'},${REGIONS[idx % REGIONS.length]},${env},RDS,db-finops-${String((idx % 35) + 1).padStart(3, '0')},${type},${owner},available,InstanceUsage:${type},24,${cost},${cpu},${p95},${mem},${round2(0.5 + rng() * 4)},${isOversized ? Math.floor(rng() * 18) : Math.floor(2500 + rng() * 9000)},${round2(rng() * 0.4)},${idle},${isOversized ? 500 : 200},0,false`;
    },
  },
  {
    file: '04_ebs_storage.csv',
    prefix: 'EBS',
    service: 'EBS',
    buildRow: (idx, date, rng) => {
      const isZombie = idx % 3 !== 0;
      const env = idx % 2 === 0 ? 'dev' : 'staging';
      const sizeGb = isZombie ? (idx % 2 === 0 ? 1000 : 500) : 120;
      const type = idx % 4 === 0 ? 'io2' : 'gp3';
      const state = isZombie ? 'unattached' : 'in-use';
      const cost = round2((sizeGb * (type === 'io2' ? 0.125 : 0.08)) / 30 + (isZombie ? 3.5 : 0));
      const owner = isZombie && idx % 5 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `acct-dev-02,${REGIONS[idx % REGIONS.length]},${env},EBS,vol-0ebs${String((idx % 90) + 1).padStart(4, '0')},${type},${owner},${state},EBS:VolumeUsage.${type},${sizeGb},${cost},0,0,0,0,0,0,${isZombie ? 24 : 0},${sizeGb},0,false`;
    },
  },
  {
    file: '05_s3_objects.csv',
    prefix: 'S3',
    service: 'S3',
    buildRow: (idx, date, rng) => {
      const isColdStandard = idx % 3 !== 1;
      const env = idx % 3 === 0 ? 'prod' : 'data';
      const storageGb = isColdStandard ? Math.floor(2400 + rng() * 3200) : Math.floor(400 + rng() * 800);
      const cost = round2((storageGb * 0.023) / 30 + (isColdStandard ? 4.2 : 0.8));
      const owner = idx % 9 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `acct-data-03,${REGIONS[idx % REGIONS.length]},${env},S3,bucket-lake-${(idx % 25) + 1},${isColdStandard ? 'Standard-NoLifecycle' : 'Intelligent-Tiering'},${owner},active,TimedStorage-ByteHrs,${storageGb},${cost},0,0,0,${round2(rng() * 12)},${isColdStandard ? Math.floor(rng() * 15) : Math.floor(1000 + rng() * 5000)},0,${isColdStandard ? 22 : 2},${storageGb},0,false`;
    },
  },
  {
    file: '06_vpc_nat_transfer.csv',
    prefix: 'NAT',
    service: 'NAT Gateway',
    buildRow: (idx, date, rng) => {
      const isNatLeak = date >= '2026-12-01' && date <= '2026-12-10' && idx % 2 === 0;
      const netGb = round2(isNatLeak ? 480 + rng() * 380 : 35 + rng() * 45);
      const cost = round2(1.08 + netGb * 0.045);
      const env = idx % 2 === 0 ? 'prod' : 'data';
      const owner = idx % 10 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `acct-prod-01,${REGIONS[idx % REGIONS.length]},${env},NAT Gateway,nat-0gw${String((idx % 20) + 1).padStart(3, '0')},nat-gateway-no-vpce,${owner},available,NatGateway-Bytes,${netGb},${cost},0,0,0,${netGb},${Math.floor(800 + rng() * 3000)},${round2(rng() * 0.5)},0,0,0,false`;
    },
  },
  {
    file: '07_elb_eip_network.csv',
    prefix: 'ELB',
    service: 'ELB',
    buildRow: (idx, date, rng) => {
      const isZombie = idx % 2 === 0;
      const isEip = idx % 3 === 0;
      const type = isEip ? 'elastic-ip' : 'application-lb';
      const state = isZombie ? 'unused' : 'active';
      const reqs = isZombie ? 0 : Math.floor(5000 + rng() * 25000);
      const cost = round2(isZombie ? (isEip ? 3.2 : 12.6) : 9.4 + rng() * 4);
      const env = idx % 2 === 0 ? 'staging' : 'prod';
      const owner = isZombie && idx % 4 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `acct-dev-02,${REGIONS[idx % REGIONS.length]},${env},ELB,elb-net-${String((idx % 45) + 1).padStart(3, '0')},${type},${owner},${state},LoadBalancerUsage,24,${cost},0,0,0,${round2(isZombie ? 0 : 18 + rng() * 25)},${reqs},0,${isZombie ? 24 : 0},0,0,false`;
    },
  },
  {
    file: '08_lambda_serverless.csv',
    prefix: 'LMB',
    service: 'Lambda',
    buildRow: (idx, date, rng) => {
      const isRetryStorm = date >= '2026-12-04' && date <= '2026-12-10' && idx % 3 !== 2;
      const errorRate = round2(isRetryStorm ? 36 + rng() * 14 : 0.4 + rng() * 1.6);
      const reqs = Math.floor(isRetryStorm ? 240000 + rng() * 160000 : 45000 + rng() * 35000);
      const cost = round2(isRetryStorm ? 19.5 + rng() * 14.0 : 2.1 + rng() * 2.5);
      const env = isRetryStorm ? 'prod' : idx % 2 === 0 ? 'prod' : 'staging';
      const owner = idx % 12 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `acct-prod-01,${REGIONS[idx % REGIONS.length]},${env},Lambda,fn-etl-worker-${(idx % 30) + 1},arm64-1024mb,${owner},active,Lambda-GB-Second,${reqs},${cost},${round2(isRetryStorm ? 82 : 28)},${round2(isRetryStorm ? 95 : 45)},${round2(isRetryStorm ? 78 : 35)},${round2(1 + rng() * 4)},${reqs},${errorRate},0,0,0,false`;
    },
  },
  {
    file: '09_cloudwatch_logs.csv',
    prefix: 'CWL',
    service: 'CloudWatch',
    buildRow: (idx, date, rng) => {
      const isExplosion = date >= '2026-12-02' && date <= '2026-12-11' && idx % 2 === 0;
      const gbIngested = round2(isExplosion ? 45 + rng() * 55 : 2.5 + rng() * 4.5);
      const cost = round2(gbIngested * 0.5 + (isExplosion ? 4.8 : 0.4));
      const env = idx % 2 === 0 ? 'prod' : 'staging';
      const owner = idx % 8 === 0 ? '' : OWNERS[idx % OWNERS.length];
      return `acct-prod-01,${REGIONS[idx % REGIONS.length]},${env},CloudWatch,lg-api-debug-${(idx % 28) + 1},${isExplosion ? 'NoRetention-DEBUG' : 'Retention-14d'},${owner},active,DataProcessing-Bytes,${gbIngested},${cost},0,0,0,${gbIngested},${Math.floor(2000 + rng() * 10000)},${round2(isExplosion ? 14 : 0.5)},0,${Math.floor(gbIngested * 4)},0,false`;
    },
  },
  {
    file: '10_bedrock_genai.csv',
    prefix: 'BDR',
    service: 'Amazon Bedrock',
    buildRow: (idx, date, rng) => {
      const isTokenSpike = date >= '2026-12-03' && date <= '2026-12-11' && idx % 3 !== 2;
      const model = isTokenSpike ? 'anthropic.claude-3-5-sonnet' : 'anthropic.claude-3-5-haiku';
      const tokens = isTokenSpike
        ? Math.floor(1_800_000 + rng() * 2_400_000)
        : Math.floor(120_000 + rng() * 220_000);
      const cost = round2((tokens / 1000) * (isTokenSpike ? 0.015 : 0.002));
      const env = isTokenSpike ? 'prod' : idx % 2 === 0 ? 'prod' : 'dev';
      const owner = idx % 14 === 0 ? '' : 'team-ai-core';
      return `acct-data-03,${REGIONS[idx % REGIONS.length]},${env},Amazon Bedrock,br-model-${(idx % 18) + 1},${model},${owner},active,InputOutputTokens,${tokens},${cost},0,0,0,${round2(rng() * 2)},${Math.floor(isTokenSpike ? 1400 : 1200)},${round2(isTokenSpike ? 6.5 : 0.4)},0,0,${tokens},false`;
    },
  },
];

async function generateFile(spec, seedOffset) {
  const targetPath = path.join(outputDir, spec.file);
  const rng = createRng(20261212 + seedOffset * 997);
  const stream = fs.createWriteStream(targetPath, { encoding: 'utf8', highWaterMark: 1024 * 1024 });

  stream.write(HEADER);

  let chunk = '';
  for (let i = 0; i < ROWS_PER_FILE; i++) {
    const date = DATES[i % DATES.length];
    const recordId = `${spec.prefix}-${String(i + 1).padStart(6, '0')}`;
    chunk += `${recordId},${date},${spec.buildRow(i, date, rng)}\n`;

    if ((i + 1) % 2500 === 0 || i === ROWS_PER_FILE - 1) {
      const canContinue = stream.write(chunk);
      chunk = '';
      if (!canContinue) {
        await new Promise((resolve) => stream.once('drain', resolve));
      }
    }
  }

  await new Promise((resolve, reject) => {
    stream.on('error', reject);
    stream.end(resolve);
  });
}

async function main() {
  fs.mkdirSync(outputDir, { recursive: true });
  const started = Date.now();
  for (let idx = 0; idx < DATASET_SPECS.length; idx++) {
    await generateFile(DATASET_SPECS[idx], idx + 1);
  }
  const elapsedMs = Date.now() - started;
  const totalRows = DATASET_SPECS.length * ROWS_PER_FILE;
  console.log(
    `Generated ${DATASET_SPECS.length} files (${totalRows.toLocaleString('en-US')} data rows) in ${outputDir} in ${elapsedMs}ms`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
