"""Security checks for an AWS account.

Each check returns a list of Finding dicts. A finding always has the same
shape, so the store and the dashboard never need to know which check made it.
"""
from __future__ import annotations

import datetime as dt
import json

import boto3
from botocore.exceptions import ClientError

SEVERITY = {"HIGH": 3, "MEDIUM": 2, "LOW": 1}

# Ports that should never be open to the whole internet.
RISKY_PORTS = {22: "SSH", 3389: "RDP", 3306: "MySQL", 5432: "PostgreSQL",
               27017: "MongoDB", 6379: "Redis", 9200: "Elasticsearch"}
WORLD = {"0.0.0.0/0", "::/0"}


def finding(check, resource, severity, message, region="global"):
    return {
        "check": check,
        "resource": resource,
        "severity": severity,
        "message": message,
        "region": region,
        "found_at": dt.datetime.now(dt.timezone.utc).isoformat(),
    }


# --------------------------------------------------------------------- S3 ---
def _bucket_is_public(s3, name):
    """Return a reason string if the bucket is public, else None."""
    # 1. Block Public Access: if all four flags are on, nothing can be public.
    try:
        cfg = s3.get_public_access_block(Bucket=name)["PublicAccessBlockConfiguration"]
        if all(cfg.values()):
            return None
    except ClientError as e:
        if e.response["Error"]["Code"] != "NoSuchPublicAccessBlockConfiguration":
            raise

    # 2. ACL grants to AllUsers / AuthenticatedUsers.
    acl = s3.get_bucket_acl(Bucket=name)
    for grant in acl.get("Grants", []):
        uri = grant.get("Grantee", {}).get("URI", "")
        if uri.endswith("/AllUsers") or uri.endswith("/AuthenticatedUsers"):
            return f"ACL grants {grant['Permission']} to {uri.rsplit('/', 1)[-1]}"

    # 3. Bucket policy with Principal "*" and Effect Allow (no Condition).
    try:
        policy = json.loads(s3.get_bucket_policy(Bucket=name)["Policy"])
    except ClientError as e:
        if e.response["Error"]["Code"] == "NoSuchBucketPolicy":
            return None
        raise
    for stmt in policy.get("Statement", []):
        principal = stmt.get("Principal")
        is_star = principal == "*" or (isinstance(principal, dict) and principal.get("AWS") == "*")
        if stmt.get("Effect") == "Allow" and is_star and not stmt.get("Condition"):
            return "Bucket policy allows Principal '*'"
    return None


def check_public_s3_buckets(session):
    s3 = session.client("s3")
    results = []
    for bucket in s3.list_buckets().get("Buckets", []):
        name = bucket["Name"]
        try:
            reason = _bucket_is_public(s3, name)
        except ClientError as e:
            results.append(finding("S3_PUBLIC_BUCKET", name, "LOW",
                                   f"Could not inspect bucket: {e.response['Error']['Code']}"))
            continue
        if reason:
            results.append(finding("S3_PUBLIC_BUCKET", name, "HIGH", reason))
    return results


# ---------------------------------------------------------- Security groups --
def check_open_security_groups(session, regions):
    results = []
    for region in regions:
        ec2 = session.client("ec2", region_name=region)
        for page in ec2.get_paginator("describe_security_groups").paginate():
            for sg in page["SecurityGroups"]:
                for rule in sg.get("IpPermissions", []):
                    cidrs = {r["CidrIp"] for r in rule.get("IpRanges", [])}
                    cidrs |= {r["CidrIpv6"] for r in rule.get("Ipv6Ranges", [])}
                    if not cidrs & WORLD:
                        continue
                    proto = rule.get("IpProtocol")
                    if proto == "-1":
                        results.append(finding("SG_OPEN_TO_WORLD", sg["GroupId"], "HIGH",
                                               "All traffic open to the internet", region))
                        continue
                    lo, hi = rule.get("FromPort", 0), rule.get("ToPort", 65535)
                    for port, label in RISKY_PORTS.items():
                        if lo <= port <= hi:
                            results.append(finding(
                                "SG_OPEN_TO_WORLD", sg["GroupId"], "HIGH",
                                f"{label} (port {port}) open to the internet", region))
    return results


# --------------------------------------------------------------------- IAM ---
def check_iam_users_without_mfa(session):
    iam = session.client("iam")
    results = []
    for page in iam.get_paginator("list_users").paginate():
        for user in page["Users"]:
            name = user["UserName"]
            # Users with no console password can't log in to the console,
            # so MFA matters less for them (they use access keys).
            try:
                iam.get_login_profile(UserName=name)
                has_console = True
            except ClientError as e:
                if e.response["Error"]["Code"] != "NoSuchEntity":
                    raise
                has_console = False
            if not iam.list_mfa_devices(UserName=name)["MFADevices"]:
                sev = "HIGH" if has_console else "MEDIUM"
                where = "console access" if has_console else "no console password"
                results.append(finding("IAM_USER_NO_MFA", name, sev,
                                       f"IAM user has no MFA device ({where})"))
    return results


def run_all_checks(session=None, regions=None):
    session = session or boto3.Session()
    if regions is None:
        regions = [session.region_name or "us-east-1"]
    findings = []
    findings += check_public_s3_buckets(session)
    findings += check_open_security_groups(session, regions)
    findings += check_iam_users_without_mfa(session)
    findings.sort(key=lambda f: -SEVERITY[f["severity"]])
    return findings
