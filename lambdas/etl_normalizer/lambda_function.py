"""
AWS Lambda ETL Normalizer — Radar de Fugas Silenciosas
Se dispara con eventos S3 (ObjectCreated) sobre el prefijo `raw/`.
Limpia y normaliza CSV (facturas) y JSON (inventario, energia_logistica)
y los escribe en formato NDJSON en `curated/` listo para AWS Glue / Amazon Athena.
"""

from __future__ import annotations

import csv
import io
import json
import os
import urllib.parse
from datetime import datetime
from typing import Any

SPANISH_DAYS = [
    "Lunes",
    "Martes",
    "Miercoles",
    "Jueves",
    "Viernes",
    "Sabado",
    "Domingo",
]


def normalize_shift(value: str | None) -> str:
    if not value:
        return "Matutino"
    cleaned = value.strip().lower()
    if "noc" in cleaned or "night" in cleaned:
        return "Nocturno"
    if "vesp" in cleaned or "tarde" in cleaned or "evening" in cleaned:
        return "Vespertino"
    return "Matutino"


def derive_day_of_week(date_str: str, explicit_day: str | None = None) -> str:
    if explicit_day and explicit_day.strip():
        return explicit_day.strip()
    try:
        dt = datetime.strptime(date_str.strip()[:10], "%Y-%m-%d")
        return SPANISH_DAYS[dt.weekday()]
    except ValueError:
        return "Desconocido"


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


def parse_records(raw_text: str, key: str) -> list[dict[str, Any]]:
    stripped = raw_text.lstrip()
    if key.lower().endswith(".csv") or (not stripped.startswith("[") and not stripped.startswith("{")):
        reader = csv.DictReader(io.StringIO(raw_text))
        return [dict(row) for row in reader]

    parsed = json.loads(raw_text)
    if isinstance(parsed, list):
        return [item for item in parsed if isinstance(item, dict)]
    if isinstance(parsed, dict) and isinstance(parsed.get("records"), list):
        return [item for item in parsed["records"] if isinstance(item, dict)]
    if isinstance(parsed, dict):
        return [parsed]
    return []


def detect_dataset(key: str) -> str:
    lowered = key.lower()
    if "inventario" in lowered or "inventory" in lowered:
        return "inventario"
    if "energia" in lowered or "energy" in lowered or "logistica" in lowered:
        return "energia_logistica"
    return "facturas"


def normalize_row(dataset: str, row: dict[str, Any]) -> dict[str, Any]:
    date_val = str(row.get("date") or row.get("fecha") or "").strip()[:10]
    shift = normalize_shift(row.get("shift") or row.get("turno"))
    plant_id = str(row.get("plant_id") or row.get("planta") or "Planta Norte").strip()
    day_of_week = derive_day_of_week(date_val, row.get("day_of_week") or row.get("dia_semana"))

    if dataset == "facturas":
        return {
            "invoice_id": str(row.get("invoice_id") or row.get("id") or "").strip(),
            "date": date_val,
            "day_of_week": day_of_week,
            "shift": shift,
            "plant_id": plant_id,
            "supplier": str(row.get("supplier") or row.get("proveedor") or "General").strip(),
            "category": str(row.get("category") or row.get("categoria") or "Operacion").strip(),
            "amount_mxn": round(to_float(row.get("amount_mxn") or row.get("monto")), 2),
            "unit_cost_mxn": round(to_float(row.get("unit_cost_mxn") or row.get("costo_unitario")), 2),
            "units_billed": to_int(row.get("units_billed") or row.get("unidades")),
        }

    if dataset == "inventario":
        consumed = to_int(row.get("consumed_qty") or row.get("consumido"))
        waste = to_int(row.get("waste_qty") or row.get("merma"))
        expected = to_int(row.get("expected_qty") or row.get("esperado"))
        return {
            "record_id": str(row.get("record_id") or row.get("id") or "").strip(),
            "date": date_val,
            "day_of_week": day_of_week,
            "shift": shift,
            "plant_id": plant_id,
            "sku": str(row.get("sku") or "SKU-GEN").strip(),
            "item_name": str(row.get("item_name") or row.get("insumo") or "Insumo").strip(),
            "consumed_qty": consumed,
            "waste_qty": waste,
            "expected_qty": expected,
            "unit_cost_mxn": round(to_float(row.get("unit_cost_mxn") or row.get("costo_unitario")), 2),
        }

    return {
        "log_id": str(row.get("log_id") or row.get("id") or "").strip(),
        "date": date_val,
        "day_of_week": day_of_week,
        "shift": shift,
        "plant_id": plant_id,
        "kwh_consumed": round(to_float(row.get("kwh_consumed") or row.get("kwh")), 2),
        "deliveries_completed": to_int(row.get("deliveries_completed") or row.get("entregas")),
        "idle_minutes": to_int(row.get("idle_minutes") or row.get("minutos_ociosos")),
        "route_zone": str(row.get("route_zone") or row.get("zona") or "General").strip(),
        "fuel_liters": round(to_float(row.get("fuel_liters") or row.get("combustible")), 2),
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
