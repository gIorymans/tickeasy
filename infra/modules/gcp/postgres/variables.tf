variable "name" {
  description = "Prefix of the instance name; a random suffix is added because Cloud SQL blocks a deleted name for a week."
  type        = string
  default     = "tickeasy-pg"
}

variable "region" {
  description = "Region of the instance."
  type        = string
}

variable "zone" {
  description = "Zone of the instance, next to the cluster."
  type        = string
}

variable "network_id" {
  description = "VPC id; the instance gets a private IP from its Private Service Access range."
  type        = string
}

variable "databases" {
  description = "One database and one user of the same name per service."
  type        = list(string)
}

variable "running" {
  description = "false stops the instance (profile off): no compute billed, disk and backups kept."
  type        = bool
  default     = true
}

variable "tier" {
  description = "Machine tier (db-custom-<vCPU>-<MB>)."
  type        = string
  default     = "db-custom-2-4096"
}

variable "max_connections" {
  description = "PostgreSQL max_connections; sized with the service pools in ADR-0004."
  type        = number
  default     = 200
}

variable "disk_size_gb" {
  description = "Initial SSD size (Cloud SQL minimum 10); grows automatically and can never shrink in place."
  type        = number
  default     = 10
}

variable "daily_backups" {
  description = "Automated daily backups, kept 7 days. The final backup on deletion is always on."
  type        = bool
  default     = false
}

variable "deletion_protection" {
  description = "Block deleting the instance from OpenTofu."
  type        = bool
  default     = true
}
