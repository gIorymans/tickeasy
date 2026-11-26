# Cloudflare in front of production (ADR-0004): proxied DNS for the Web App and the API,
# TLS Full (strict) with a Cloudflare Origin CA certificate for the origin, and a WAF rule
# that keeps internal endpoints off the Internet.

variable "zone_id" {
  description = "Cloudflare zone of the domain."
  type        = string
}

variable "domain" {
  description = "Apex domain: the Web App is <domain>, the API Gateway api.<domain>."
  type        = string
}

variable "dns_enabled" {
  description = "Create the proxied A records. False in profile off, when there is no load balancer."
  type        = bool
  default     = true
}

variable "lb_ip" {
  description = "IP of the load balancer the records point to; null when dns_enabled is false."
  type        = string
  default     = null
}

variable "nat_ip" {
  description = "NAT IP allowed to call the waiting room trigger (SigNoz webhook); null when there is none."
  type        = string
  default     = null
}

locals {
  api_host = "api.${var.domain}"

  # Everything under /api/v1/internal/ is blocked at the edge (dev-only endpoints included),
  # except the waiting room trigger when it comes from the NAT IP. Without a NAT IP (profile
  # off) there is no exception; the rule language has no `false` literal to stand in for it.
  internal_paths = "(http.host eq \"${local.api_host}\" and starts_with(lower(http.request.uri.path), \"/api/v1/internal/\"))"
  internal_block = var.nat_ip == null ? local.internal_paths : "(${local.internal_paths} and not (starts_with(lower(http.request.uri.path), \"/api/v1/internal/waiting-room/\") and ip.src eq ${var.nat_ip}))"
}

# --- DNS --------------------------------------------------------------------------------

resource "cloudflare_dns_record" "this" {
  for_each = var.dns_enabled ? toset([var.domain, local.api_host]) : toset([])

  zone_id = var.zone_id
  name    = each.value
  type    = "A"
  content = var.lb_ip
  proxied = true
  ttl     = 1 # automatic; required for proxied records
  comment = "Tickeasy production load balancer (managed by OpenTofu)"
}

# --- TLS --------------------------------------------------------------------------------

resource "cloudflare_zone_setting" "ssl" {
  zone_id    = var.zone_id
  setting_id = "ssl"
  value      = "strict"
}

resource "cloudflare_zone_setting" "always_use_https" {
  zone_id    = var.zone_id
  setting_id = "always_use_https"
  value      = "on"
}

resource "cloudflare_zone_setting" "min_tls_version" {
  zone_id    = var.zone_id
  setting_id = "min_tls_version"
  value      = "1.2"
}

# Origin certificate for Traefik: trusted by Cloudflare (Full strict), not by browsers,
# which only ever talk to Cloudflare.
resource "tls_private_key" "origin" {
  algorithm = "RSA"
  rsa_bits  = 2048
}

resource "tls_cert_request" "origin" {
  private_key_pem = tls_private_key.origin.private_key_pem

  subject {
    common_name = var.domain
  }
}

resource "cloudflare_origin_ca_certificate" "this" {
  csr                = tls_cert_request.origin.cert_request_pem
  hostnames          = sort([var.domain, "*.${var.domain}"]) # Cloudflare returns them sorted; any other order shows as a replacement
  request_type       = "origin-rsa"
  requested_validity = 5475 # 15 years, the maximum
}

# --- WAF --------------------------------------------------------------------------------

resource "cloudflare_ruleset" "custom" {
  zone_id     = var.zone_id
  name        = "Tickeasy custom rules"
  description = "Managed by OpenTofu (infra/modules/common/cloudflare)"
  kind        = "zone"
  phase       = "http_request_firewall_custom"

  rules = [{
    ref         = "block_internal_endpoints"
    description = "Internal endpoints are not public; only the NAT IP may call the waiting room trigger"
    expression  = local.internal_block
    action      = "block"
    enabled     = true
  }]
}

output "origin_certificate" {
  description = "PEM certificate for the origin (Traefik)."
  value       = cloudflare_origin_ca_certificate.this.certificate
}

output "origin_private_key" {
  description = "PEM private key of the origin certificate."
  value       = tls_private_key.origin.private_key_pem
  sensitive   = true
}

output "api_host" {
  description = "Host name of the API Gateway."
  value       = local.api_host
}
