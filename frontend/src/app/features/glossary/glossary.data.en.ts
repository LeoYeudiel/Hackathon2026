import type { GlossaryEntry } from './glossary.data';

export const GLOSSARY_ENTRIES_EN: GlossaryEntry[] = [
  // =========================================================================
  // 1. LEAK CAUSES ACROSS THE 10 AWS SERVICES
  // =========================================================================
  {
    id: 'leak-cur',
    category: 'LEAKS',
    badge: '1. Billing CUR',
    title: 'AWS Cost & Usage Report (CUR) — Spend Spikes & Untagged Spend',
    subtitle: 'Consolidated billing baseline by account, environment, and resource owner',
    severity: 'Media',
    triggerRule: 'service contains "billing" with avg network_gb_out >= 120 GB or tokens_used > 100,000; or empty owner_tag',
    wasteFormula: '35% of spiking CUR billing line cost + 15% governance risk penalty on resources missing owner_tag',
    description:
      'The AWS CUR is the financial source of truth. When unexpected outbound transfer charges, unallocated GenAI consumption, or rows without an Owner tag appear, accurate cost allocation (showback/chargeback) breaks down and silent leaks go unnoticed across accounts.',
    rootCauses: [
      'Manual console or Terraform deployments without mandatory tagging policies (Tag Policies / SCP).',
      'Shared sandbox accounts where multiple teams provision resources without setting owner_tag.',
      'Cross-region data transfers or internet egress accumulating inside generic CUR billing lines.',
    ],
    remediationSteps: [
      'Enforce AWS Organizations Tag Policies requiring owner_tag, environment, and cost_center.',
      'Enable Cost Allocation Tags in Billing Console and configure AWS Budgets with 80% and 100% alerts.',
      'Audit the Untagged Spend KPI weekly until it reaches $0.',
    ],
    awsCliExample: 'aws resourcegroupstaggingapi get-resources --query "ResourceTagMappingList[?length(Tags)==\`0\`].ResourceARN"',
    relatedColumns: ['service', 'cost_usd', 'owner_tag', 'network_gb_out', 'tokens_used'],
    keywords: ['cur', 'billing', 'untagged', 'tags', 'owner', 'showback', 'chargeback'],
  },
  {
    id: 'leak-ec2',
    category: 'LEAKS',
    badge: '2. Amazon EC2',
    title: 'Amazon EC2 — 24/7 Idle Instances & Over-Provisioning',
    subtitle: 'Compute running outside working hours across dev, staging, or qa environments',
    severity: 'Crítica',
    triggerRule: 'environment in (dev, staging, qa) and (idle_hours >= 12 h/day or avg_cpu_pct < 12%)',
    wasteFormula: '65% waste when both CPU < 12% and idle_hours >= 12h/day; 50% when either condition is met',
    description:
      'EC2 instances in non-production environments often stay running 168 hours per week even though teams only work ~45 hours. Picking oversized families (e.g., m5.2xlarge at <10% CPU) multiplies monthly cloud bills unnecessarily.',
    rootCauses: [
      'No AWS Instance Scheduler configured to stop dev/staging/qa instances overnight and on weekends (auto_stop_enabled = false).',
      'Instance sizing based on historical peak estimates without reviewing AWS Compute Optimizer.',
      'Legacy test instances left running indefinitely after a sprint ends.',
    ],
    remediationSteps: [
      'Implement automated off-hours shutdown (19:00 to 08:00 and weekends) to save ~65% in dev/qa.',
      'Apply rightsizing by stepping down one size tier or migrating to Graviton instances (t4g / m7g).',
      'Cover steady production workloads with Compute Savings Plans (1-year, No Upfront).',
    ],
    awsCliExample: 'aws ec2 stop-instances --instance-ids i-0123456789abcdef0',
    relatedColumns: ['environment', 'avg_cpu_pct', 'idle_hours', 'auto_stop_enabled', 'resource_type'],
    keywords: ['ec2', 'compute', 'idle', '24/7', 'cpu', 'rightsizing', 'auto_stop', 'dev', 'staging'],
  },
  {
    id: 'leak-rds',
    category: 'LEAKS',
    badge: '3. Amazon RDS',
    title: 'Amazon RDS — Oversized Databases Running 24/7',
    subtitle: 'Relational database engines with low CPU/RAM utilization in non-prod environments',
    severity: 'Crítica',
    triggerRule: 'service contains "rds", environment in (dev, staging, qa) and (idle_hours >= 12 or avg_cpu_pct < 12%)',
    wasteFormula: '50% to 65% of monthly RDS engine spend',
    description:
      'An RDS instance (PostgreSQL, MySQL, Oracle, or SQL Server) bills hourly compute, provisioned storage, and IOPS even when it receives zero queries for 14 hours every day.',
    rootCauses: [
      'Production DB clones (e.g., db.r5.xlarge Multi-AZ) spun up in staging without downsizing or disabling Multi-AZ.',
      'QA environments left running overnight without Stop/Start scheduling.',
      'Intermittent workloads that could run on Aurora Serverless v2 scaling down to 0.5 ACU.',
    ],
    remediationSteps: [
      'Disable Multi-AZ in dev/qa environments and downsize to db.t4g.medium / db.t4g.small.',
      'Schedule Lambda + EventBridge to stop RDS instances off-hours (note: AWS auto-starts stopped RDS after 7 days, so automate the cycle).',
      'Evaluate migrating test engines to Amazon Aurora Serverless v2.',
    ],
    awsCliExample: 'aws rds stop-db-instance --db-instance-identifier db-staging-orders',
    relatedColumns: ['environment', 'avg_cpu_pct', 'avg_memory_pct', 'idle_hours', 'auto_stop_enabled'],
    keywords: ['rds', 'database', 'sql', 'postgres', 'mysql', 'multi-az', 'idle', 'serverless'],
  },
  {
    id: 'leak-ebs',
    category: 'LEAKS',
    badge: '4. Amazon EBS',
    title: 'Amazon EBS — Orphan Volumes (Unattached / Zombies)',
    subtitle: 'gp2/gp3/io1 block volumes still billing after their EC2 instance was terminated',
    severity: 'Alta',
    triggerRule: 'state = "unattached" or "unused"',
    wasteFormula: '100% of volume cost (anomaly score 92/100)',
    description:
      'When an EC2 instance with DeleteOnTermination disabled is terminated, its EBS volumes remain in available/unattached state. They continue billing per GB/month indefinitely while delivering zero operational value.',
    rootCauses: [
      'Manual or Auto Scaling terminations without setting DeleteOnTermination=true.',
      'Volumes created for temporary migrations or ad-hoc backups forgotten without an Owner tag.',
      'Legacy gp2 or io1 volumes kept instead of cheaper gp3.',
    ],
    remediationSteps: [
      'Take a low-cost S3 backup snapshot before deleting any orphan volume.',
      'Delete unattached volumes that have had no attachment for over 14 days.',
      'Migrate remaining active gp2 volumes to gp3 (~20% savings with zero downtime).',
    ],
    awsCliExample: 'aws ec2 describe-volumes --filters Name=status,Values=available --query "Volumes[*].[VolumeId,Size,VolumeType]"',
    relatedColumns: ['state', 'storage_gb', 'cost_usd', 'owner_tag'],
    keywords: ['ebs', 'volumes', 'unattached', 'orphan', 'zombie', 'gp2', 'gp3', 'snapshot'],
  },
  {
    id: 'leak-s3',
    category: 'LEAKS',
    badge: '5. Amazon S3',
    title: 'Amazon S3 — Cold Data Kept in Standard Tier Without Lifecycle Rules',
    subtitle: 'Buckets accumulating historical archives, backups, or logs with no tier transition',
    severity: 'Alta',
    triggerRule: 'service contains "s3" and resource_type contains "NoLifecycle"',
    wasteFormula: '48% of monthly bucket cost stored in S3 Standard instead of IA/Glacier tiers',
    description:
      'Storing terabytes of untouched files older than 30 days in S3 Standard ($0.023/GB) costs up to 5x more than S3 Glacier Instant Retrieval or S3 Intelligent-Tiering.',
    rootCauses: [
      'Buckets created without S3 Lifecycle Policies or S3 Intelligent-Tiering enabled.',
      'Object versioning enabled without expiring noncurrent versions.',
      'Incomplete multipart uploads silently accumulating over time.',
    ],
    remediationSteps: [
      'Enable S3 Intelligent-Tiering on buckets with unpredictable access patterns.',
      'Add Lifecycle rules to transition objects to Standard-IA at 30 days and Glacier Deep Archive at 90/180 days.',
      'Add an AbortIncompleteMultipartUpload rule after 7 days.',
    ],
    awsCliExample: 'aws s3api put-bucket-lifecycle-configuration --bucket mi-bucket-historico --lifecycle-configuration file://lifecycle.json',
    relatedColumns: ['resource_type', 'storage_gb', 'cost_usd', 'state'],
    keywords: ['s3', 'bucket', 'lifecycle', 'standard', 'intelligent-tiering', 'glacier', 'storage'],
  },
  {
    id: 'leak-nat',
    category: 'LEAKS',
    badge: '6. NAT Gateway',
    title: 'NAT Gateway & Network — Heavy Outbound Traffic Without VPC Endpoint',
    subtitle: 'GB transfers to S3 or DynamoDB unnecessarily billed at $0.045/GB',
    severity: 'Crítica',
    triggerRule: 'service contains "nat" and avg network_gb_out >= 180 GB per interval',
    wasteFormula: 'total network_gb_out × $0.045 USD/GB × 72% recoverable via free Gateway VPC Endpoint',
    description:
      'When EC2 instances, ECS containers, or Lambdas inside a private subnet fetch data from Amazon S3 or DynamoDB without a Gateway VPC Endpoint, all traffic routes through the NAT Gateway at $0.045 per GB processed.',
    rootCauses: [
      'Missing free Gateway VPC Endpoints for S3 and DynamoDB in private route tables.',
      'ETL pipelines or ML jobs repeatedly downloading large datasets through NAT.',
      'Cross-AZ traffic between subnets in different Availability Zones.',
    ],
    remediationSteps: [
      'Create a free Gateway VPC Endpoint for com.amazonaws.<region>.s3 and com.amazonaws.<region>.dynamodb ($0/hr and $0/GB).',
      'Attach the endpoint to every private Route Table in the VPC.',
      'Inspect VPC Flow Logs to identify top outbound destinations.',
    ],
    awsCliExample: 'aws ec2 create-vpc-endpoint --vpc-id vpc-123456 --service-name com.amazonaws.us-east-1.s3 --route-table-ids rtb-abc123',
    relatedColumns: ['network_gb_out', 'resource_type', 'cost_usd'],
    keywords: ['nat', 'gateway', 'vpc', 'endpoint', 'network', 'traffic', 'egress', '0.045'],
  },
  {
    id: 'leak-elb',
    category: 'LEAKS',
    badge: '7. ELB & EIP',
    title: 'Load Balancers (ALB/NLB/CLB) With Zero Traffic & Idle Elastic IPs',
    subtitle: 'Active networking infrastructure serving zero requests or unassociated public IPs',
    severity: 'Alta',
    triggerRule: '(service contains "elb" with requests_count = 0) or state in (unused, unattached)',
    wasteFormula: '100% of fixed hourly balancer or EIP cost (score 92/100)',
    description:
      'Every Application or Network Load Balancer incurs a fixed hourly fee (~$16–$22/month base) even with zero backend targets or 0 requests. Unassociated Elastic IPs (or those attached to stopped instances) also incur hourly charges since 2024.',
    rootCauses: [
      'POC or retired microservice load balancers left behind with empty Target Groups.',
      'Manually reserved Elastic IPs forgotten after destroying CloudFormation/Terraform stacks.',
      'Multiple small dedicated ALBs that could be consolidated via Host/Path routing.',
    ],
    remediationSteps: [
      'Consolidate multiple microservices behind a single ALB using host/path listener rules.',
      'Delete load balancers with Sum(RequestCount) == 0 over the past 14 days.',
      'Release every Elastic IP where AssociationId is null.',
    ],
    awsCliExample: 'aws ec2 describe-addresses --query "Addresses[?AssociationId==null].[PublicIp,AllocationId]"',
    relatedColumns: ['requests_count', 'state', 'cost_usd'],
    keywords: ['elb', 'alb', 'nlb', 'eip', 'elastic ip', 'load balancer', 'unused', 'zombie'],
  },
  {
    id: 'leak-lambda',
    category: 'LEAKS',
    badge: '8. AWS Lambda',
    title: 'AWS Lambda — Retry Storms & High Invocation Error Rates',
    subtitle: 'Repeated failed invocations inflating billed execution duration (GB-seconds)',
    severity: 'Crítica',
    triggerRule: 'service contains "lambda" and avg error_rate_pct >= 18%',
    wasteFormula: 'cost_usd × min(75%, error_rate_pct / 100)',
    description:
      'In asynchronous invocations or SQS/Kinesis/Stream triggers, a Lambda function failing due to timeouts or code bugs is automatically retried multiple times. Deterministic errors amplify invocations 3x+ until hitting full timeout.',
    rootCauses: [
      'Missing Dead Letter Queue (DLQ) or OnFailure destination with capped MaximumRetryAttempts.',
      'Overly long timeouts (e.g., 300s–900s) hanging on down APIs or exhausted DB pools.',
      'Over- or under-provisioned memory causing slow, expensive executions.',
    ],
    remediationSteps: [
      'Set MaximumRetryAttempts=1 or 2 and route persistent failures to an SQS DLQ.',
      'Enable ReportBatchItemFailures on SQS/DynamoDB event source mappings to avoid reprocessing entire batches.',
      'Run AWS Lambda Power Tuning to find the optimal memory-to-duration balance.',
    ],
    awsCliExample: 'aws lambda put-function-event-invoke-config --function-name mi-funcion --maximum-retry-attempts 1',
    relatedColumns: ['error_rate_pct', 'requests_count', 'cost_usd'],
    keywords: ['lambda', 'serverless', 'retries', 'retry storm', 'error_rate', 'dlq', 'timeout'],
  },
  {
    id: 'leak-cloudwatch',
    category: 'LEAKS',
    badge: '9. CloudWatch Logs',
    title: 'Amazon CloudWatch Logs — Unbounded Debug Ingestion & No Retention',
    subtitle: 'Log Groups storing gigabytes of DEBUG logs with "Never Expire" retention',
    severity: 'Media',
    triggerRule: 'service contains "cloudwatch" and (resource_type contains "NoRetention" or avg network_gb_out >= 25 GB)',
    wasteFormula: '55% of monthly Log Group cost',
    description:
      'By default, CloudWatch creates Log Groups with infinite retention (Never Expire). Combined with LOG_LEVEL=DEBUG left enabled in production or staging, log ingestion ($0.50/GB) and cumulative storage grow without bound.',
    rootCauses: [
      'Auto-created Lambda or ECS Log Groups missing an explicit RetentionInDays policy.',
      'Full DEBUG stack traces or raw JSON payloads logged on every request.',
      'No cold export to S3 or Infrequent Access log class configured.',
    ],
    remediationSteps: [
      'Set 7–14 days retention in dev/staging and 30–90 days in production per compliance needs.',
      'Switch production log levels from DEBUG to INFO or WARN.',
      'Evaluate CloudWatch Logs Infrequent Access class (50% cheaper ingestion) for audit logs.',
    ],
    awsCliExample: 'aws logs put-retention-policy --log-group-name /aws/lambda/api-prod --retention-in-days 14',
    relatedColumns: ['resource_type', 'network_gb_out', 'storage_gb', 'cost_usd'],
    keywords: ['cloudwatch', 'logs', 'retention', 'noretention', 'debug', 'ingestion'],
  },
  {
    id: 'leak-bedrock',
    category: 'LEAKS',
    badge: '10. Amazon Bedrock',
    title: 'Amazon Bedrock GenAI — Excessive Premium Model Usage Without Routing',
    subtitle: 'Sending simple tasks to Claude Sonnet / Opus with no prompt caching',
    severity: 'Crítica',
    triggerRule: 'service contains "bedrock", premium model (Sonnet / Opus) and tokens_used above baseline threshold',
    wasteFormula: '58% of monthly Bedrock endpoint spend recoverable via Model Routing + Prompt Caching',
    description:
      'Routing repetitive long prompts, simple classification, or basic extraction directly to frontier models like Claude 3.5 Sonnet or Opus multiplies cost per million tokens by 5x–15x compared to lightweight models like Claude 3.5 Haiku or Amazon Nova Micro.',
    rootCauses: [
      'No intelligent Model Routing matched to query complexity.',
      'Long system instructions and RAG context re-sent identically without Prompt Caching.',
      'Unbounded agent loops or missing max_tokens caps per user/session.',
    ],
    remediationSteps: [
      'Route classification, extraction, and short summarization tasks to Claude 3.5 Haiku / Amazon Nova Lite.',
      'Enable Bedrock Prompt Caching to cut repeated input token cost by up to 90%.',
      'Enforce per-tenant token quotas and semantic caching for frequent queries.',
    ],
    awsCliExample: 'aws bedrock list-foundation-models --by-provider Anthropic --query "modelSummaries[*].modelId"',
    relatedColumns: ['resource_type', 'tokens_used', 'requests_count', 'cost_usd'],
    keywords: ['bedrock', 'genai', 'ai', 'tokens', 'sonnet', 'opus', 'haiku', 'routing', 'caching'],
  },

  // =========================================================================
  // 2. CSV COLUMN DICTIONARY (23-COLUMN FOCUS SCHEMA)
  // =========================================================================
  {
    id: 'col-cost-env',
    category: 'CSV_COLUMNS',
    badge: 'Finance & Context',
    title: 'cost_usd, environment & owner_tag',
    subtitle: 'Financial and organizational governance columns in every usage record',
    severity: 'Informativa',
    description:
      'Allow the engine to join daily line-item cost, determine whether a resource runs in non-production (dev, staging, qa vs prod), and identify which team owns the spend.',
    rootCauses: [
      'Zero or negative cost_usd distorts averages; it should reflect net USD spend.',
      'Empty owner_tag is automatically normalized to "untagged" (no governance).',
      'environment controls whether non-prod off-hours idleness rules apply (dev/staging/qa).',
    ],
    remediationSteps: [
      'Ensure every provisioned resource carries a valid owner_tag (e.g., team-platform, team-data).',
      'Keep environment values consistent: prod, staging, dev, or qa.',
    ],
    relatedColumns: ['cost_usd', 'environment', 'owner_tag', 'account_id', 'region'],
    keywords: ['cost_usd', 'environment', 'owner_tag', 'columns', 'csv', 'focus'],
  },
  {
    id: 'col-compute-idle',
    category: 'CSV_COLUMNS',
    badge: 'Compute Telemetry',
    title: 'avg_cpu_pct, p95_cpu_pct, avg_memory_pct, idle_hours & auto_stop_enabled',
    subtitle: 'Actual utilization metrics used to detect 24/7 idle waste',
    severity: 'Informativa',
    description:
      'Measure how much real work an EC2 instance or RDS database performed each day. An avg_cpu_pct < 12% paired with idle_hours >= 12 and auto_stop_enabled=false is the classic footprint of an oversized 24/7 server.',
    rootCauses: [
      'Low average CPU (<12%) alongside low p95 CPU signals over-provisioned vCPUs.',
      'High idle_hours (>=12h) reflect overnight and weekend hours without auto-stop.',
    ],
    remediationSteps: [
      'In healthy dev/qa environments, target idle_hours <= 4 and auto_stop_enabled = true.',
      'In production or active dev, aim for avg_cpu_pct between 35% and 70% via rightsizing.',
    ],
    relatedColumns: ['avg_cpu_pct', 'p95_cpu_pct', 'avg_memory_pct', 'idle_hours', 'auto_stop_enabled'],
    keywords: ['cpu', 'memory', 'idle_hours', 'auto_stop_enabled', 'telemetry', 'csv'],
  },
  {
    id: 'col-net-serverless-ai',
    category: 'CSV_COLUMNS',
    badge: 'Network, Serverless & AI',
    title: 'network_gb_out, requests_count, error_rate_pct, storage_gb & tokens_used',
    subtitle: 'Service-specific usage counters for NAT, S3, ELB, Lambda, CloudWatch, and Bedrock',
    severity: 'Informativa',
    description:
      'Each AWS service leaks in a distinct dimension: outbound GB on NAT/Logs, request volume and error % on ELB/Lambda, stored GB on EBS/S3, and token counts on Amazon Bedrock.',
    rootCauses: [
      'network_gb_out >= 180 GB on NAT Gateway signals traffic missing a VPC Endpoint.',
      'requests_count = 0 on ELB reveals unused load balancers.',
      'error_rate_pct >= 18% on Lambda exposes retry storms.',
      'High tokens_used on Sonnet/Opus models highlights missing Model Routing.',
    ],
    remediationSteps: [
      'Track these metrics daily across the 30-day window of each CSV file.',
    ],
    relatedColumns: ['network_gb_out', 'requests_count', 'error_rate_pct', 'storage_gb', 'tokens_used'],
    keywords: ['network_gb_out', 'requests_count', 'error_rate_pct', 'storage_gb', 'tokens_used', 'csv'],
  },
  {
    id: 'col-state-type',
    category: 'CSV_COLUMNS',
    badge: 'Identity & State',
    title: 'state, resource_type, service, resource_id & date',
    subtitle: 'Multi-source correlation keys and resource lifecycle state',
    severity: 'Informativa',
    description:
      'The engine groups rows by (service + environment + resource_id) and builds the daily spend time series using date (YYYY-MM-DD). Fields like state (running, in-use, unattached, unused) and resource_type (gp3, Standard-NoLifecycle, Retention-14d, claude-3-5-haiku) drive configuration efficiency checks.',
    rootCauses: [
      'state = unattached or unused triggers immediate Zombie Resource detection (score 92).',
      'resource_type suffixes such as NoLifecycle or NoRetention flag missing FinOps hygiene.',
    ],
    remediationSteps: [
      'Keep ISO YYYY-MM-DD formatting in date and consistent unique resource_id identifiers.',
    ],
    relatedColumns: ['record_id', 'date', 'account_id', 'region', 'service', 'resource_id', 'resource_type', 'state'],
    keywords: ['state', 'resource_type', 'service', 'resource_id', 'date', 'unattached', 'unused'],
  },

  // =========================================================================
  // 3. FINOPS CONCEPTS & STATISTICAL ENGINE
  // =========================================================================
  {
    id: 'concept-mad',
    category: 'FINOPS_CONCEPTS',
    badge: 'Robust Statistics',
    title: 'Median + MAD (Robust Z-Score for Daily Spend Anomalies)',
    subtitle: 'How Leak Radar isolates abnormal daily spend spikes without outlier bias',
    severity: 'Informativa',
    triggerRule: 'zRobust = 0.6745 × (daily_spend - median) / MAD >= 1.5  OR  daily_spend > median × 1.18',
    description:
      'Unlike classical mean and standard deviation (which get skewed by a single extreme spike), Median and MAD (Median Absolute Deviation) capture the true normal baseline of the month and highlight only genuinely anomalous days in red.',
    rootCauses: [
      'An infinite loop deployment, DDoS burst, or heavy Bedrock batch pushes a single day far above 18% of the monthly median.',
    ],
    remediationSteps: [
      'Correlate red spike days on the Daily Spend Trend chart with the Anomalous Resources table and deployment history for that date.',
    ],
    keywords: ['median', 'mad', 'zscore', 'daily anomaly', 'spike', 'statistics'],
  },
  {
    id: 'concept-score',
    category: 'FINOPS_CONCEPTS',
    badge: 'Prioritization',
    title: 'Anomaly Score (0–100) & FinOps Waste Categories',
    subtitle: 'How leaks are prioritized and grouped across the 4 executive quadrants',
    severity: 'Informativa',
    triggerRule: 'A resource is flagged as anomalous when it triggers at least one rule and reaches score >= 35',
    wasteFormula: 'Sum of estimatedWasteUsd grouped into 4 categories: 24/7 Idleness, Network/Serverless/Logs, GenAI Bedrock, and Zombies/Untagged',
    description:
      'Every correlated resource receives a 0–100 score based on rule severity (Zombies 92, Lambda 88, NAT 86, Bedrock 84, EC2/RDS 80–95, CloudWatch 78, S3 70, CUR 62) plus +8 points when owner_tag is missing.',
    rootCauses: [
      'Lets engineering teams tackle the top 20% of resources driving 80% of financial waste first.',
    ],
    remediationSteps: [
      'Mark findings in Leak Radar as "In progress" or "Resolved" to track recovered savings in real time.',
    ],
    keywords: ['score', 'anomaly score', 'categories', 'prioritization', 'savings', 'annualized'],
  },
  {
    id: 'concept-budget-thresholds',
    category: 'FINOPS_CONCEPTS',
    badge: 'Budget Control',
    title: 'Cloud Budget, Thresholds (80% / 100%) & Annualized Savings',
    subtitle: 'Real-time link between Leak Radar findings and the Cloud Budget module',
    severity: 'Informativa',
    wasteFormula: 'Annualized Savings = Detected Monthly Waste × 12 months',
    description:
      'When configuring your monthly budget in Onboarding according to organization size (Freelancer, Small, Medium, or Enterprise), the platform tracks cumulative spend against Warning (e.g., 80%) and Critical (100%) thresholds so teams act before month-end billing surprises.',
    rootCauses: [
      'A budget without early warning thresholds leaves teams discovering overruns only when the final AWS invoice arrives.',
    ],
    remediationSteps: [
      'Tailor your monthly budget and monitored services in "Configure budget & services" to match your company profile.',
      'Keep actual consumption below 80% of budget and waste percentage under 10%.',
    ],
    keywords: ['budget', 'threshold', 'warning', 'critical', 'annualized savings', 'onboarding'],
  },
];
