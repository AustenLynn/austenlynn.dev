# Real-user performance beacon. Browsers post to /api/vitals on the site;
# Nginx forwards the request here without the visitor's IP address or
# browser details. The function validates each sample and writes it as one
# JSON log line. p75 values come from CloudWatch Logs Insights (docs/runbook.md).

data "archive_file" "vitals" {
  type        = "zip"
  output_path = "${path.module}/build/vitals.zip"

  source {
    content  = file("${path.module}/../functions/vitals/index.mjs")
    filename = "index.mjs"
  }
  source {
    content  = file("${path.module}/../functions/vitals/logic.mjs")
    filename = "logic.mjs"
  }
}

resource "aws_iam_role" "vitals" {
  name               = "${var.name}-vitals"
  description        = "Execution role for the austenlynn-site vitals beacon function"
  assume_role_policy = data.aws_iam_policy_document.contact_trust.json # same trust: Lambda only
}

resource "aws_cloudwatch_log_group" "vitals" {
  name              = "/aws/lambda/${var.name}-vitals"
  retention_in_days = var.vitals_retention_days
}

data "aws_iam_policy_document" "vitals" {
  statement {
    sid       = "WriteOwnLogs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.vitals.arn}:*"]
  }
}

resource "aws_iam_role_policy" "vitals" {
  name   = "vitals"
  role   = aws_iam_role.vitals.id
  policy = data.aws_iam_policy_document.vitals.json
}

resource "aws_lambda_function" "vitals" {
  function_name    = "${var.name}-vitals"
  description      = "Real-user Core Web Vitals beacon for the austenlynn-site portfolio"
  role             = aws_iam_role.vitals.arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.vitals.output_path
  source_code_hash = data.archive_file.vitals.output_base64sha256
  memory_size      = 128
  timeout          = 3

  # Caps cost and abuse when set (see the variable). -1 means no cap.
  reserved_concurrent_executions = var.vitals_reserved_concurrency

  depends_on = [aws_cloudwatch_log_group.vitals, aws_iam_role_policy.vitals]
}

# Called by Nginx (server to server), so no CORS. The address is not
# published anywhere a browser sees it.
resource "aws_lambda_function_url" "vitals" {
  function_name      = aws_lambda_function.vitals.function_name
  authorization_type = "NONE"
}
