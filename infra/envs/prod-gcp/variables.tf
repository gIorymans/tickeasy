variable "project_id" {
  description = "GCP project that hosts production."
  type        = string
  default     = "tickeasy-prod-515715"
}

variable "region" {
  description = "Region for regional resources."
  type        = string
  default     = "asia-southeast1"
}

variable "zone" {
  description = "Single zone for the cluster and VMs (ADR-0004). Moved from -a to -b on 2026-12-17 after repeated GCE_STOCKOUT in -a."
  type        = string
  default     = "asia-southeast1-b"
}

variable "postgres_zone" {
  description = "Zone of the Cloud SQL instance. Stays in -a, where it was created: moving it would not help (it holds data and is only stopped/started) and the stockout hit compute, not Cloud SQL."
  type        = string
  default     = "asia-southeast1-a"
}

variable "tailscale_tag" {
  description = "Tag of production VMs in the tailnet; must be in tagOwners and allowed for the OAuth client."
  type        = string
  default     = "tag:prod-server"
}

variable "tailscale_oauth_client_id" {
  description = "Production Tailscale OAuth client id."
  type        = string
  sensitive   = true
}

variable "tailscale_oauth_client_secret" {
  description = "Production Tailscale OAuth client secret."
  type        = string
  sensitive   = true
}

variable "integration_secrets" {
  description = "Credentials of external integrations by Secret Manager id: google-client-id, google-client-secret, zalopay-app-id, zalopay-key1, zalopay-key2, mail-username, mail-password, google-translate-api-key. An integration turns on once all of its keys are set."
  type        = map(string)
  sensitive   = true
  default     = {}

  validation {
    condition = alltrue([for k in keys(var.integration_secrets) : contains(
      ["google-client-id", "google-client-secret", "zalopay-app-id", "zalopay-key1", "zalopay-key2", "mail-username", "mail-password", "google-translate-api-key"], k
    )])
    error_message = "Unknown integration secret id."
  }
}

variable "domain" {
  description = "Production domain (Cloudflare zone)."
  type        = string
  default     = "tickeasy.io.vn"
}

variable "cloudflare_zone_id" {
  description = "Cloudflare zone id of var.domain."
  type        = string
  default     = "be616d95b29492672cbc80265ed2c5a2"
}

variable "cloudflare_api_token" {
  description = "Cloudflare API token scoped to the zone: DNS Edit, Zone Settings Edit, Zone WAF Edit, SSL and Certificates Edit."
  type        = string
  sensitive   = true
}

variable "profile" {
  description = "Operating profile of ADR-0004: off, small or peak. No default on purpose: every plan and apply names it (CI passes PROD_PROFILE)."
  type        = string

  validation {
    condition     = contains(["off", "small", "peak"], var.profile)
    error_message = "profile must be off, small or peak."
  }
}

variable "on_demand_handover" {
  description = "Run both on-demand pools (base and core) at full size while a profile switch moves pods between them."
  type        = bool
  default     = false
}
