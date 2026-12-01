# Custom domain. Nothing here is created until var.domain_name is set, which
# happens after the domain has been registered in Route 53 (registration
# creates the hosted zone looked up below).
#
# NOT YET APPLIED: the domain was not registered when this was written, so
# this file has passed `terraform validate` but has never run against AWS.
# Attaching the domain takes two applies: the first creates the certificate
# and its DNS validation records; once Lightsail shows the certificate as
# issued (a few minutes), the second attaches it to the container service.

# Route 53 hosted zone IDs for alias records that point at a Lightsail
# container service, from the Lightsail user guide ("Route 53 alias record
# for container service").
locals {
  lightsail_container_zone_ids = {
    "us-east-1"      = "Z06246771KYU0IRHI74W4"
    "us-east-2"      = "Z10362273VJ548563IY84"
    "us-west-2"      = "Z0959753D43BBB908BAV"
    "eu-west-1"      = "Z0624732FELAMMKW3Y21"
    "eu-west-2"      = "Z0624918ZXDYQZLOXA66"
    "eu-central-1"   = "Z06137433FV04OY4EC6L0"
    "ap-southeast-1" = "Z0625921354DRJH4EY9V0"
  }

  domain_hosts = local.has_domain ? [var.domain_name, "www.${var.domain_name}"] : []
}

data "aws_route53_zone" "site" {
  count = local.has_domain ? 1 : 0
  name  = var.domain_name
}

resource "aws_lightsail_certificate" "site" {
  count                     = local.has_domain ? 1 : 0
  name                      = "${var.name}-cert"
  domain_name               = var.domain_name
  subject_alternative_names = ["www.${var.domain_name}"]
}

# Proves to Lightsail that the domain is ours, so it issues the certificate.
resource "aws_route53_record" "cert_validation" {
  for_each = toset(local.domain_hosts)

  zone_id = data.aws_route53_zone.site[0].zone_id
  name = one([
    for o in aws_lightsail_certificate.site[0].domain_validation_options :
    o.resource_record_name if o.domain_name == each.key
  ])
  type = "CNAME"
  ttl  = 300
  records = [one([
    for o in aws_lightsail_certificate.site[0].domain_validation_options :
    o.resource_record_value if o.domain_name == each.key
  ])]
  allow_overwrite = true
}

# austenlynn.dev and www.austenlynn.dev -> the container service.
resource "aws_route53_record" "site" {
  for_each = toset(local.domain_hosts)

  zone_id = data.aws_route53_zone.site[0].zone_id
  name    = each.key
  type    = "A"

  alias {
    name                   = trimprefix(local.default_origin, "https://")
    zone_id                = local.lightsail_container_zone_ids[var.region]
    evaluate_target_health = true
  }
}

# Lets the contact function send from an address on the domain (for example
# hello@austenlynn.dev), with DKIM signing so the mail is trusted.
resource "aws_sesv2_email_identity" "domain" {
  count          = local.has_domain ? 1 : 0
  email_identity = var.domain_name
}

resource "aws_route53_record" "dkim" {
  count = local.has_domain ? 3 : 0

  zone_id = data.aws_route53_zone.site[0].zone_id
  name    = "${aws_sesv2_email_identity.domain[0].dkim_signing_attributes[0].tokens[count.index]}._domainkey.${var.domain_name}"
  type    = "CNAME"
  ttl     = 1800
  records = ["${aws_sesv2_email_identity.domain[0].dkim_signing_attributes[0].tokens[count.index]}.dkim.amazonses.com"]
}
