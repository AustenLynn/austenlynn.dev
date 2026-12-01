# Contact form back end: a Lambda function behind a function URL. It checks a
# submission, applies a rate limit (DynamoDB) and emails it through SES.
# The function has its own role, so no access keys exist anywhere.

resource "aws_dynamodb_table" "rate" {
  name         = "${var.name}-contact-rate"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"

  attribute {
    name = "pk"
    type = "S"
  }

  # Counters and the daily salt delete themselves.
  ttl {
    attribute_name = "expires"
    enabled        = true
  }

  # Encrypted at rest with the default AWS-owned key (DynamoDB's default).
}

resource "aws_sesv2_email_identity" "inbox" {
  email_identity = var.contact_to
}

data "archive_file" "contact" {
  type        = "zip"
  output_path = "${path.module}/build/contact.zip"

  source {
    content  = file("${path.module}/../functions/contact/index.mjs")
    filename = "index.mjs"
  }
  source {
    content  = file("${path.module}/../functions/contact/logic.mjs")
    filename = "logic.mjs"
  }
}

data "aws_iam_policy_document" "contact_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "contact" {
  name               = "${var.name}-contact"
  description        = "Execution role for the austenlynn-site contact form function"
  assume_role_policy = data.aws_iam_policy_document.contact_trust.json
}

resource "aws_cloudwatch_log_group" "contact" {
  name              = "/aws/lambda/${var.name}-contact"
  retention_in_days = 14
}

data "aws_iam_policy_document" "contact" {
  statement {
    sid       = "WriteOwnLogs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.contact.arn}:*"]
  }

  statement {
    sid       = "RateLimitCounters"
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem"]
    resources = [aws_dynamodb_table.rate.arn]
  }

  # Sending is allowed only from the site's own verified identities.
  statement {
    sid       = "SendContactMail"
    actions   = ["ses:SendEmail"]
    resources = ["arn:aws:ses:${var.region}:${data.aws_caller_identity.current.account_id}:identity/*"]

    condition {
      test     = "StringEquals"
      variable = "ses:FromAddress"
      values   = [local.contact_from]
    }
  }
}

resource "aws_iam_role_policy" "contact" {
  name   = "contact"
  role   = aws_iam_role.contact.id
  policy = data.aws_iam_policy_document.contact.json
}

resource "aws_lambda_function" "contact" {
  function_name    = "${var.name}-contact"
  description      = "Contact form handler for the austenlynn-site portfolio"
  role             = aws_iam_role.contact.arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.contact.output_path
  source_code_hash = data.archive_file.contact.output_base64sha256
  memory_size      = 256
  timeout          = 10

  environment {
    variables = {
      ALLOWED_ORIGINS = join(",", local.allowed_origins)
      CONTACT_TO      = var.contact_to
      CONTACT_FROM    = local.contact_from
      RATE_TABLE      = aws_dynamodb_table.rate.name
      RATE_PER_SENDER = tostring(var.rate_per_sender)
      RATE_PER_DAY    = tostring(var.rate_per_day)
    }
  }

  depends_on = [aws_cloudwatch_log_group.contact, aws_iam_role_policy.contact]
}

resource "aws_lambda_function_url" "contact" {
  function_name      = aws_lambda_function.contact.function_name
  authorization_type = "NONE"

  # The browser's script may only call this from the site itself.
  cors {
    allow_origins = local.allowed_origins
    allow_methods = ["POST"]
    allow_headers = ["content-type"]
    max_age       = 3600
  }
}

# A public function URL needs two grants on the function (InvokeFunctionUrl,
# and InvokeFunction limited to URL calls). The AWS provider adds both when
# it creates a URL with authorization_type NONE, so none are declared here.
