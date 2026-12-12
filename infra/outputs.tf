output "site_url" {
  description = "Public address of the site."
  value       = local.site_origin
}

output "lightsail_url" {
  description = "Lightsail's default address for the container service."
  value       = local.default_origin
}

output "container_service_name" {
  value = aws_lightsail_container_service.site.name
}

output "contact_endpoint" {
  description = "Function URL the contact form posts to."
  value       = aws_lambda_function_url.contact.function_url
}

output "contact_function_name" {
  value = aws_lambda_function.contact.function_name
}

output "github_deploy_role_arn" {
  description = "Role the GitHub Actions deploy job assumes."
  value       = aws_iam_role.github_deploy.arn
}

output "inbox_verification_status" {
  description = "SUCCESS once the verification link SES emailed has been clicked."
  value       = aws_sesv2_email_identity.inbox.verification_status
}

output "vitals_endpoint" {
  description = "Function URL Nginx forwards /api/vitals to (repository variable VITALS_ENDPOINT)."
  value       = aws_lambda_function_url.vitals.function_url
}

output "vitals_function_name" {
  value = aws_lambda_function.vitals.function_name
}
