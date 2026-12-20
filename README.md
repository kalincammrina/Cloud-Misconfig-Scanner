# Cloud Misconfiguration Scanner

Website (live): https://kalincammrina.github.io/Cloud-Misconfig-Scanner/

Scans an AWS account for three of the most common cloud security mistakes, on a schedule, and shows the results on a React dashboard.

| Check | What it looks for | Why it matters |
|---|---|---|
| `S3_PUBLIC_BUCKET` | Buckets readable by anyone (public ACL or `Principal: "*"` policy) and not protected by Block Public Access | Public buckets are behind many real data leaks |
| `SG_OPEN_TO_WORLD` | Security groups allowing `0.0.0.0/0` or `::/0` to SSH, RDP, databases, or all traffic | Bots scan the whole internet for open ports within minutes |
| `IAM_USER_NO_MFA` | IAM users with no MFA device (HIGH if they can log in to the console) | A leaked password alone gives full access |

## Architecture

```
EventBridge (every 6 h) ──► Lambda "misconfig-scanner" ──boto3──► S3 / EC2 / IAM APIs (read-only)
                                       │
                                       ▼
                               DynamoDB "misconfig-findings"
                                       ▲
React dashboard ──HTTPS GET──► Lambda Function URL "misconfig-api"
```

- **Least privilege:** the scanner role gets the AWS-managed read-only `SecurityAudit` policy plus write access to one table. The API role can only read that table.
- **Serverless and cheap:** no servers to patch. For one account this stays inside the AWS free tier.

## Folder layout

```
src/scanner/checks.py    the three security checks
src/scanner/store.py     save/load findings in DynamoDB
src/scanner/handler.py   Lambda entry points (scan_handler, api_handler)
src/scanner/__main__.py  run it from your laptop
tests/                   unit tests using moto (fake AWS, no account needed)
infra/main.tf            Terraform: DynamoDB, 2 Lambdas, IAM roles, schedule, function URL
dashboard/               React (Vite) dashboard
```

## Step 1: run the tests (no AWS account needed)

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
pytest -v
```

`moto` fakes S3, EC2, IAM and DynamoDB in memory, so the tests create a public bucket, an open SSH group and so on, then check that the scanner catches them.

## Step 2: run it against your own account from your laptop

1. Install the AWS CLI and run `aws configure` with an IAM user's access keys. Don't use root keys.
2. Run:
   ```bash
   cd src && python -m scanner --region ap-south-1
   ```
3. To see findings, create a test security group in the EC2 console with port 22 open to `0.0.0.0/0`, then run the scan again. Delete the group afterwards.

## Step 3: deploy to AWS with Terraform

```bash
cd infra
terraform init
terraform apply          # type "yes"; note the api_url output
aws lambda invoke --function-name misconfig-scanner out.json && cat out.json   # first scan now
```

## Step 4: run the dashboard

```bash
cd dashboard
cp .env.example .env     # paste api_url into VITE_API_URL
npm install
npm run dev              # open http://localhost:5173
```

Without `.env` the dashboard shows demo data, which is handy for screenshots.

## Clean up (avoid charges)

```bash
cd infra && terraform destroy
```

## Ideas to extend it
- More checks: root account access keys, CloudTrail disabled, unencrypted EBS volumes, old access keys over 90 days.
- Send HIGH findings to email with Amazon SNS.
- Auto-fix: turn on Block Public Access for a flagged bucket.
- Scan several accounts with `sts:AssumeRole`.
