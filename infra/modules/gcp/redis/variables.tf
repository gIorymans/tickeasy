variable "name" {
  description = "Instance name."
  type        = string
  default     = "tickeasy-redis"
}

variable "region" {
  description = "Region of the instance."
  type        = string
}

variable "zone" {
  description = "Zone of the primary, next to the cluster; the replica goes to another zone."
  type        = string
}

variable "network_id" {
  description = "VPC id the instance is reachable from."
  type        = string
}

variable "reserved_ip_range" {
  description = "Name of the Private Service Access range the instance takes its IP from."
  type        = string
}

variable "memory_size_gb" {
  description = "Memory of the instance."
  type        = number
  default     = 1
}
