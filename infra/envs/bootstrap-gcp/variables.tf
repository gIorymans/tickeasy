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

variable "github_repository" {
  description = "Only workflows from this repository (owner/name) may impersonate the deployer."
  type        = string
  default     = "gIorymans/tickeasy"
}

variable "image_keep_count" {
  description = "Most recent versions kept per image; older ones are cleaned up."
  type        = number
  default     = 20
}
