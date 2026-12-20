terraform {
  required_version = ">= 1.5"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 5.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.4" }
  }
}

provider "aws" {
  region = var.region
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "scan_schedule" {
  description = "How often the scanner runs (EventBridge schedule expression)"
  type        = string
  default     = "rate(6 hours)"
}

variable "dashboard_origin" {
  description = "Where the React dashboard is served from (for CORS)"
  type        = string
  default     = "http://localhost:5173"
}

# ------------------------------------------------------------- DynamoDB ----
resource "aws_dynamodb_table" "findings" {
  name         = "misconfig-findings"
  billing_mode = "PAY_PER_REQUEST" # free tier friendly: pay only per request
  hash_key     = "scan_id"
  range_key    = "finding_id"

  attribute {
    name = "scan_id"
    type = "S"
  }
  attribute {
    name = "finding_id"
    type = "S"
  }
}

# --------------------------------------------------------- Lambda package --
data "archive_file" "lambda_zip" {
  type        = "zip"
  source_dir  = "${path.module}/../src"
  output_path = "${path.module}/build/scanner.zip"
  # boto3 is already in the Lambda Python runtime, so no dependencies to bundle.
}

# ------------------------------------------------------------ IAM roles ----
data "aws_iam_policy_document" "assume_lambda" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

# Scanner role: read-only access to what it inspects + write to its table.
resource "aws_iam_role" "scanner" {
  name               = "misconfig-scanner-role"
  assume_role_policy = data.aws_iam_policy_document.assume_lambda.json
}

resource "aws_iam_role_policy_attachment" "scanner_logs" {
  role       = aws_iam_role.scanner.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy_attachment" "scanner_audit" {
  role       = aws_iam_role.scanner.name
  policy_arn = "arn:aws:iam::aws:policy/SecurityAudit" # AWS-managed read-only audit policy
}

resource "aws_iam_role_policy" "scanner_table" {
  role = aws_iam_role.scanner.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:PutItem", "dynamodb:BatchWriteItem"]
      Resource = aws_dynamodb_table.findings.arn
    }]
  })
}

# API role: may only read the findings table (least privilege).
resource "aws_iam_role" "api" {
  name               = "misconfig-api-role"
  assume_role_policy = data.aws_iam_policy_document.assume_lambda.json
}

resource "aws_iam_role_policy_attachment" "api_logs" {
  role       = aws_iam_role.api.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "api_table" {
  role = aws_iam_role.api.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:GetItem", "dynamodb:Query"]
      Resource = aws_dynamodb_table.findings.arn
    }]
  })
}

# ------------------------------------------------------- Lambda functions --
locals {
  common_env = {
    FINDINGS_TABLE = aws_dynamodb_table.findings.name
    SCAN_REGIONS   = var.region
  }
}

resource "aws_lambda_function" "scanner" {
  function_name    = "misconfig-scanner"
  role             = aws_iam_role.scanner.arn
  runtime          = "python3.12"
  handler          = "scanner.handler.scan_handler"
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  timeout          = 120
  memory_size      = 256
  environment { variables = local.common_env }
}

resource "aws_lambda_function" "api" {
  function_name    = "misconfig-api"
  role             = aws_iam_role.api.arn
  runtime          = "python3.12"
  handler          = "scanner.handler.api_handler"
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  timeout          = 10
  environment { variables = local.common_env }
}

# Public HTTPS URL for the dashboard to call (read-only data).
resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "NONE"
  cors {
    allow_origins = [var.dashboard_origin]
    allow_methods = ["GET"]
  }
}

# ------------------------------------------------- EventBridge schedule ----
resource "aws_cloudwatch_event_rule" "schedule" {
  name                = "misconfig-scanner-schedule"
  schedule_expression = var.scan_schedule
}

resource "aws_cloudwatch_event_target" "scanner" {
  rule = aws_cloudwatch_event_rule.schedule.name
  arn  = aws_lambda_function.scanner.arn
}

resource "aws_lambda_permission" "allow_eventbridge" {
  statement_id  = "AllowEventBridge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.scanner.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.schedule.arn
}

output "api_url" {
  value = aws_lambda_function_url.api.function_url
}
