"""Save and load findings in DynamoDB.

Table design: partition key "scan_id" (one per run), sort key "finding_id".
A special item with finding_id = "#META" holds the scan summary, and a
"latest" pointer item lets the API find the newest scan in one read.
"""
import os
import uuid
from datetime import datetime, timezone

import boto3

TABLE = os.environ.get("FINDINGS_TABLE", "misconfig-findings")


def _table(resource=None):
    return (resource or boto3.resource("dynamodb")).Table(TABLE)


def save_scan(findings, resource=None):
    table = _table(resource)
    scan_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:6]
    with table.batch_writer() as batch:
        for i, f in enumerate(findings):
            batch.put_item(Item={"scan_id": scan_id, "finding_id": f"{i:05d}", **f})
        counts = {s: sum(1 for f in findings if f["severity"] == s) for s in ("HIGH", "MEDIUM", "LOW")}
        batch.put_item(Item={"scan_id": scan_id, "finding_id": "#META",
                             "total": len(findings), **counts})
        batch.put_item(Item={"scan_id": "latest", "finding_id": "#POINTER", "points_to": scan_id})
    return scan_id


def load_latest(resource=None):
    from boto3.dynamodb.conditions import Key
    table = _table(resource)
    ptr = table.get_item(Key={"scan_id": "latest", "finding_id": "#POINTER"}).get("Item")
    if not ptr:
        return {"scan_id": None, "summary": None, "findings": []}
    scan_id = ptr["points_to"]
    items, kwargs = [], {"KeyConditionExpression": Key("scan_id").eq(scan_id)}
    while True:
        resp = table.query(**kwargs)
        items += resp["Items"]
        if "LastEvaluatedKey" not in resp:
            break
        kwargs["ExclusiveStartKey"] = resp["LastEvaluatedKey"]
    meta = next((i for i in items if i["finding_id"] == "#META"), None)
    findings = [i for i in items if i["finding_id"] != "#META"]
    if meta:
        meta = {k: int(v) if hasattr(v, "as_integer_ratio") else v for k, v in meta.items()}
    return {"scan_id": scan_id, "summary": meta, "findings": findings}
