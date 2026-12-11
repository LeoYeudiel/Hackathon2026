import json
import unittest

from lambda_function import transform_object


class TestLambdaNormalizer(unittest.TestCase):
    def test_transforms_csv_facturas_to_ndjson(self):
        csv_data = (
            "invoice_id,date,day_of_week,shift,plant_id,supplier,category,amount_mxn,unit_cost_mxn,units_billed\n"
            "FAC-1,2026-11-10,Martes,nocturno,Planta Norte,LogiPack Express,Insumos,21900,192,114\n"
        )
        curated_key, ndjson, count = transform_object(csv_data, "raw/facturas/lote_nov.csv")

        self.assertEqual(curated_key, "curated/facturas/lote_nov.jsonl")
        self.assertEqual(count, 1)
        row = json.loads(ndjson)
        self.assertEqual(row["shift"], "Nocturno")
        self.assertEqual(row["amount_mxn"], 21900.0)

    def test_transforms_json_energia_and_derives_day(self):
        json_data = json.dumps([
            {
                "log_id": "ENE-1",
                "date": "2026-11-10",
                "shift": "night",
                "plant_id": "Planta Norte",
                "kwh_consumed": 790,
                "deliveries_completed": 41,
                "idle_minutes": 98,
            }
        ])
        curated_key, ndjson, count = transform_object(json_data, "raw/energia_logistica/nov.json")

        self.assertEqual(curated_key, "curated/energia_logistica/nov.jsonl")
        self.assertEqual(count, 1)
        row = json.loads(ndjson)
        self.assertEqual(row["day_of_week"], "Martes")
        self.assertEqual(row["shift"], "Nocturno")
        self.assertEqual(row["deliveries_completed"], 41)


if __name__ == "__main__":
    unittest.main()
