import json
import os

import boto3
import pytest
from moto import mock_aws

os.environ.setdefault("AWS_DEFAULT_REGION", "us-east-1")
os.environ.setdefault("AWS_ACCESS_KEY_ID", "testing")
os.environ.setdefault("AWS_SECRET_ACCESS_KEY", "testing")

from scanner import checks, store  # noqa: E402


@pytest.fixture
def session():
    with mock_aws():
        yield boto3.Session(region_name="us-east-1")


def test_public_bucket_policy_is_flagged(session):
    s3 = session.client("s3")
    s3.create_bucket(Bucket="public-one")
    s3.put_bucket_policy(Bucket="public-one", Policy=json.dumps({
        "Version": "2012-10-17",
        "Statement": [{"Effect": "Allow", "Principal": "*", "Action": "s3:GetObject",
                       "Resource": "arn:aws:s3:::public-one/*"}]}))
    s3.create_bucket(Bucket="private-one")
    found = checks.check_public_s3_buckets(session)
    assert [f["resource"] for f in found] == ["public-one"]


def test_block_public_access_wins(session):
    s3 = session.client("s3")
    s3.create_bucket(Bucket="locked")
    s3.put_bucket_acl(Bucket="locked", ACL="public-read")
    s3.put_public_access_block(Bucket="locked", PublicAccessBlockConfiguration={
        "BlockPublicAcls": True, "IgnorePublicAcls": True,
        "BlockPublicPolicy": True, "RestrictPublicBuckets": True})
    assert checks.check_public_s3_buckets(session) == []


def test_public_acl_is_flagged(session):
    s3 = session.client("s3")
    s3.create_bucket(Bucket="acl-bucket")
    s3.put_bucket_acl(Bucket="acl-bucket", ACL="public-read")
    found = checks.check_public_s3_buckets(session)
    assert found and "AllUsers" in found[0]["message"]


def test_open_ssh_security_group(session):
    ec2 = session.client("ec2")
    sg = ec2.create_security_group(GroupName="bad", Description="bad")["GroupId"]
    ec2.authorize_security_group_ingress(GroupId=sg, IpPermissions=[{
        "IpProtocol": "tcp", "FromPort": 22, "ToPort": 22,
        "IpRanges": [{"CidrIp": "0.0.0.0/0"}]}])
    good = ec2.create_security_group(GroupName="good", Description="ok")["GroupId"]
    ec2.authorize_security_group_ingress(GroupId=good, IpPermissions=[{
        "IpProtocol": "tcp", "FromPort": 22, "ToPort": 22,
        "IpRanges": [{"CidrIp": "10.0.0.0/8"}]}])
    found = checks.check_open_security_groups(session, ["us-east-1"])
    assert [f["resource"] for f in found] == [sg]
    assert "SSH" in found[0]["message"]


def test_iam_user_without_mfa(session):
    iam = session.client("iam")
    iam.create_user(UserName="alice")
    iam.create_login_profile(UserName="alice", Password="Xx-123456789!")
    iam.create_user(UserName="ci-bot")
    found = {f["resource"]: f["severity"] for f in checks.check_iam_users_without_mfa(session)}
    assert found == {"alice": "HIGH", "ci-bot": "MEDIUM"}


def test_save_and_load_roundtrip(session):
    ddb = session.resource("dynamodb")
    ddb.create_table(TableName=store.TABLE, BillingMode="PAY_PER_REQUEST",
                     KeySchema=[{"AttributeName": "scan_id", "KeyType": "HASH"},
                                {"AttributeName": "finding_id", "KeyType": "RANGE"}],
                     AttributeDefinitions=[{"AttributeName": "scan_id", "AttributeType": "S"},
                                           {"AttributeName": "finding_id", "AttributeType": "S"}])
    f = [checks.finding("X", "r1", "HIGH", "m"), checks.finding("Y", "r2", "LOW", "m")]
    scan_id = store.save_scan(f, resource=ddb)
    latest = store.load_latest(resource=ddb)
    assert latest["scan_id"] == scan_id
    assert latest["summary"]["HIGH"] == 1 and len(latest["findings"]) == 2
