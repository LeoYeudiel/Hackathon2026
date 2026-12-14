import json
import unittest

from lambda_function import transform_object


class TestLambdaNormalizer(unittest.TestCase):
    def test_transforms_csv_billing_cur_and_marks_untagged(self):
        csv_data = (
            "record_id,date,account_id,region,environment,service,resource_id,resource_type,owner_tag,state,usage_type,usage_quantity,cost_usd,avg_cpu_pct,p95_cpu_pct,avg_memory_pct,network_gb_out,requests_count,error_rate_pct,idle_hours,storage_gb,tokens_used,auto_stop_enabled\n"
            "CUR-000001,2026-12-04,acct-prod-01,us-east-1,DEV,NAT Gateway,res-nat-1,cur-line-item,,active,NatGateway-Bytes,240,42.50,0,0,0,240,1200,0.5,0,0,0,false\n"
        )
        curated_key, ndjson, count = transform_object(csv_data, "raw/billing_cur/01_aws_billing_cur.csv")

        self.assertEqual(curated_key, "curated/billing_cur/01_aws_billing_cur.jsonl")
        self.assertEqual(count, 1)
        row = json.loads(ndjson)
        self.assertEqual(row["environment"], "dev")
        self.assertEqual(row["owner_tag"], "untagged")
        self.assertEqual(row["cost_usd"], 42.5)
        self.assertFalse(row["auto_stop_enabled"])

    def test_transforms_ec2_and_bedrock_sources(self):
        ec2_json = json.dumps([
            {
                "record_id": "EC2-000001",
                "date": "2026-12-05",
                "account_id": "acct-dev-02",
                "region": "us-east-1",
                "environment": "staging",
                "service": "EC2",
                "resource_id": "i-0ec20001",
                "resource_type": "m6i.2xlarge",
                "owner_tag": "team-platform",
                "state": "running",
                "cost_usd": 22.4,
                "avg_cpu_pct": 4.8,
                "idle_hours": 19,
                "auto_stop_enabled": False,
            }
        ])
        curated_ec2, ndjson_ec2, count_ec2 = transform_object(ec2_json, "raw/ec2_compute/batch.json")
        self.assertEqual(curated_ec2, "curated/ec2_compute/batch.jsonl")
        self.assertEqual(count_ec2, 1)
        self.assertEqual(json.loads(ndjson_ec2)["avg_cpu_pct"], 4.8)

        bedrock_json = json.dumps([
            {
                "record_id": "BDR-000001",
                "date": "2026-12-06",
                "service": "Amazon Bedrock",
                "resource_id": "br-model-1",
                "resource_type": "anthropic.claude-3-5-sonnet",
                "tokens_used": 2500000,
                "cost_usd": 37.5,
            }
        ])
        curated_bdr, ndjson_bdr, count_bdr = transform_object(bedrock_json, "raw/bedrock_genai/tokens.json")
        self.assertEqual(curated_bdr, "curated/bedrock_genai/tokens.jsonl")
        self.assertEqual(count_bdr, 1)
        self.assertEqual(json.loads(ndjson_bdr)["tokens_used"], 2500000)


if __name__ == "__main__":
    unittest.main()
