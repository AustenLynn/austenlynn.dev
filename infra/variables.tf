variable "region" {
  description = "AWS region for every resource."
  type        = string
  default     = "us-east-1"
}

variable "name" {
  description = "Prefix for resource names."
  type        = string
  default     = "austenlynn-site"
}

variable "github_repository" {
  description = "owner/name of the GitHub repository allowed to deploy."
  type        = string
  default     = "AustenLynn/austenlynn.dev"
}

variable "container_power" {
  description = "Lightsail container service size. nano is the smallest."
  type        = string
  default     = "nano"
}

variable "container_scale" {
  description = "Number of container nodes."
  type        = number
  default     = 1
}

variable "contact_to" {
  description = "Inbox that receives contact form messages. Kept out of the repository."
  type        = string
  sensitive   = true
}

variable "contact_from" {
  description = "Verified SES sender address. Defaults to contact_to until a domain identity exists."
  type        = string
  default     = ""
  sensitive   = true
}

variable "domain_name" {
  description = "Custom domain (for example austenlynn.dev). Leave empty until it is registered in Route 53."
  type        = string
  default     = ""
}

variable "rate_per_sender" {
  description = "Contact messages allowed per sender per day."
  type        = number
  default     = 5
}

variable "rate_per_day" {
  description = "Contact messages allowed in total per day."
  type        = number
  default     = 60
}

locals {
  has_domain = var.domain_name != ""

  # The address visitors use. The custom domain wins once it is attached.
  default_origin = trimsuffix(aws_lightsail_container_service.site.url, "/")
  site_origin    = local.has_domain ? "https://${var.domain_name}" : local.default_origin

  # Origins the contact function accepts posts from.
  allowed_origins = compact([
    local.default_origin,
    local.has_domain ? "https://${var.domain_name}" : "",
    local.has_domain ? "https://www.${var.domain_name}" : "",
  ])

  contact_from = var.contact_from != "" ? var.contact_from : var.contact_to
}
