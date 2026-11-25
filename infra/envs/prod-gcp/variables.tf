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
