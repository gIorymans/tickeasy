variable "project_id" {
  description = "Project id, used as the bucket name prefix (bucket names are global)."
  type        = string
}

variable "region" {
  description = "Location of the buckets."
  type        = string
}

variable "backup_retention_days" {
  description = "Age after which backup objects are deleted."
  type        = number
  default     = 30
}

variable "private_buckets" {
  description = "Names of private service buckets, created as <project_id>-<name>."
  type        = list(string)
  default     = []
}
