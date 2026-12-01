# The site itself: an Nginx container on a Lightsail container service.
# Terraform owns the service; the pipeline pushes images and creates
# deployments (.github/workflows/ci.yml), so no image is referenced here.

resource "aws_lightsail_container_service" "site" {
  name        = var.name
  power       = var.container_power
  scale       = var.container_scale
  is_disabled = false

  dynamic "public_domain_names" {
    for_each = local.has_domain ? [1] : []
    content {
      certificate {
        certificate_name = aws_lightsail_certificate.site[0].name
        domain_names     = [var.domain_name, "www.${var.domain_name}"]
      }
    }
  }

  # The certificate must be validated before the domain can be attached.
  depends_on = [aws_route53_record.cert_validation]
}
