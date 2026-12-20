"""AWS Lambda entry points.

scan_handler  - run by an EventBridge schedule: scan the account, save findings.
api_handler   - behind a Lambda Function URL: return the latest scan as JSON
                for the React dashboard.
"""
import json
import os

from .checks import run_all_checks
from .store import load_latest, save_scan


def scan_handler(event, context):
    regions = [r.strip() for r in os.environ.get("SCAN_REGIONS", "").split(",") if r.strip()] or None
    findings = run_all_checks(regions=regions)
    scan_id = save_scan(findings)
    print(json.dumps({"scan_id": scan_id, "findings": len(findings)}))
    return {"scan_id": scan_id, "findings": len(findings)}


def api_handler(event, context):
    return {
        "statusCode": 200,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(load_latest(), default=str),
    }
