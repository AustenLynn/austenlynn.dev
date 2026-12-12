# GitHub Actions deploys (.github/workflows/ci.yml, job `deploy`).
# The job assumes this role through GitHub's OIDC login, so no AWS keys are
# stored in the repository.

# The account's GitHub OIDC provider already exists (it is managed by the
# EVAMED project's Terraform), so it is looked up here, not created.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

data "aws_iam_policy_document" "github_deploy_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    # Only jobs running in the `production` environment, which only `main`
    # may use.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["${var.github_oidc_subject_prefix}:environment:production"]
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  name                 = "${var.name}-github-deploy"
  description          = "GitHub Actions deploys the austenlynn-site container and contact function"
  assume_role_policy   = data.aws_iam_policy_document.github_deploy_trust.json
  max_session_duration = 3600
}

data "aws_iam_policy_document" "github_deploy" {
  # Push an image and roll out a deployment on this one container service.
  statement {
    sid = "DeployContainerService"
    actions = [
      "lightsail:CreateContainerServiceDeployment",
      "lightsail:RegisterContainerImage",
      "lightsail:GetContainerImages",
      "lightsail:GetContainerServiceDeployments",
    ]
    resources = [aws_lightsail_container_service.site.arn]
  }

  # These two do not support resource-level permissions.
  statement {
    sid = "RegistryLoginAndRead"
    actions = [
      "lightsail:CreateContainerServiceRegistryLogin",
      "lightsail:GetContainerServices",
    ]
    resources = ["*"]
  }

  # Ship new code for the two functions (their settings stay in Terraform).
  statement {
    sid       = "UpdateContactFunctionCode"
    actions   = ["lambda:UpdateFunctionCode", "lambda:GetFunction", "lambda:GetFunctionConfiguration"]
    resources = [aws_lambda_function.contact.arn, aws_lambda_function.vitals.arn]
  }
}

resource "aws_iam_role_policy" "github_deploy" {
  name   = "deploy"
  role   = aws_iam_role.github_deploy.id
  policy = data.aws_iam_policy_document.github_deploy.json
}
