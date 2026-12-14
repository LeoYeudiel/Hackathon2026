"""
AWS Lambda ETL Normalizer — Radar FinOps de Fugas en Nube AWS
Se dispara con eventos S3 (ObjectCreated) sobre el prefijo `raw/`.
Limpia y normaliza CSV, JSON y NDJSON de las 10 fuentes AWS (CUR, EC2, RDS, EBS, S3,
NAT Gateway, ELB/EIP, Lambda, CloudWatch y Amazon Bedrock) al esquema unificado tipo FOCUS
y los escribe en NDJSON dentro de `curated/` listo para AWS Glue / Amazon Athena.
"""

from __future__ import annotations

import csv
import io
import json
import os
import urllib.parse
from typing import Any

DATASET_PREFIX_MAP = [
    ("billing_cur", "billing_cur"),
    ("cur", "billing_cur"),
    ("ec2", "ec2_compute"),
    ("rds", "rds_databases"),
    ("ebs", "ebs_storage"),
    ("s3", "s3_objects"),
    ("nat", "vpc_nat_transfer"),
    ("elb", "elb_eip_network"),
    ("eip", "elb_eip_network"),
    ("lambda", "lambda_serverless"),
    ("cloudwatch", "cloudwatch_logs"),
    ("bedrock", "bedrock_genai"),
]


def to_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(str(value).replace(",", "").strip())
    except (TypeError, ValueError):
        return default


def to_int(value: Any, default: int = 0) -> int:
    try:
        return int(float(str(value).replace(",", "").strip()))
    except (TypeError, ValueError):
        return default


def to_bool(value: Any, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return default
    cleaned = str(value).strip().lower()
    if cleaned in ("true", "1", "yes", "si", "sí"):
        return True
    if cleaned in ("false", "0", "no"):
        return False
    return default


def detect_dataset(key: str) -> str:
    lowered = key.lower()
    for token, dataset in DATASET_PREFIX_MAP:
        if token in lowered:
            return dataset
    return "billing_cur"


def parse_records(raw_text: str, key: str) -> list[dict[str, Any]]:
    stripped = raw_text.lstrip()
    if key.lower().endswith(".csv") or (not stripped.startswith("[") and not stripped.startswith("{")):
        reader = csv.DictReader(io.StringIO(raw_text))
        return [dict(row) for row in reader]

    # Soporta JSON array, objeto {"records": [...]} o NDJSON (.jsonl)
    if "\n" in stripped and stripped.startswith("{") and not stripped.rstrip().endswith("]"):
        lines = [line.strip() for line in stripped.splitlines() if line.strip()]
        if len(lines) > 1:
            return [json.loads(line) for line in lines]

    parsed = json.loads(raw_text)
    if isinstance(parsed, list):
        return [item for item in parsed if isinstance(item, dict)]
    if isinstance(parsed, dict) and isinstance(parsed.get("records"), list):
        return [item for item in parsed["records"] if isinstance(item, dict)]
    if isinstance(parsed, dict):
        return [parsed]
    return []


def normalize_row(dataset: str, row: dict[str, Any]) -> dict[str, Any]:
    date_val = str(row.get("date") or row.get("fecha") or "").strip()[:10]
    env = str(row.get("environment") or row.get("env") or "prod").strip().lower()
    owner_raw = str(row.get("owner_tag") or row.get("owner") or "").strip()
    owner_tag = owner_raw if owner_raw else "untagged"

    return {
        "source_dataset": dataset,
        "record_id": str(row.get("record_id") or row.get("id") or "").strip(),
        "date": date_val,
        "account_id": str(row.get("account_id") or "acct-prod-01").strip(),
        "region": str(row.get("region") or "us-east-1").strip(),
        "environment": env,
        "service": str(row.get("service") or dataset).strip(),
        "resource_id": str(row.get("resource_id") or "res-unknown").strip(),
        "resource_type": str(row.get("resource_type") or "standard").strip(),
        "owner_tag": owner_tag,
        "state": str(row.get("state") or "active").strip().lower(),
        "usage_type": str(row.get("usage_type") or "StandardUsage").strip(),
        "usage_quantity": round(to_float(row.get("usage_quantity")), 2),
        "cost_usd": round(to_float(row.get("cost_usd")), 2),
        "avg_cpu_pct": round(to_float(row.get("avg_cpu_pct")), 2),
        "p95_cpu_pct": round(to_float(row.get("p95_cpu_pct")), 2),
        "avg_memory_pct": round(to_float(row.get("avg_memory_pct")), 2),
        "network_gb_out": round(to_float(row.get("network_gb_out")), 2),
        "requests_count": to_int(row.get("requests_count")),
        "error_rate_pct": round(to_float(row.get("error_rate_pct")), 2),
        "idle_hours": to_int(row.get("idle_hours")),
        "storage_gb": to_int(row.get("storage_gb")),
        "tokens_used": to_int(row.get("tokens_used")),
        "auto_stop_enabled": to_bool(row.get("auto_stop_enabled")),
    }


def transform_object(raw_text: str, key: str) -> tuple[str, str, int]:
    dataset = detect_dataset(key)
    raw_rows = parse_records(raw_text, key)
    normalized = [normalize_row(dataset, r) for r in raw_rows if (r.get("date") or r.get("fecha"))]
    ndjson = "\n".join(json.dumps(item, ensure_ascii=False) for item in normalized)
    filename = os.path.basename(key).rsplit(".", 1)[0] + ".jsonl"
    curated_key = f"curated/{dataset}/{filename}"
    return curated_key, ndjson, len(normalized)


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    import boto3

    s3 = boto3.client("s3")
    processed: list[dict[str, Any]] = []

    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        key = urllib.parse.unquote_plus(record["s3"]["object"]["key"])
        if not key.startswith("raw/"):
            continue

        obj = s3.get_object(Bucket=bucket, Key=key)
        raw_text = obj["Body"].read().decode("utf-8-sig")
        curated_key, ndjson, count = transform_object(raw_text, key)

        s3.put_object(
            Bucket=bucket,
            Key=curated_key,
            Body=ndjson.encode("utf-8"),
            ContentType="application/x-ndjson",
        )
        processed.append({"source": key, "target": curated_key, "records": count})

    return {"statusCode": 200, "processed": processed}
