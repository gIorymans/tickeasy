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
  description = "Single zone for the cluster and VMs (ADR-0004)."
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
