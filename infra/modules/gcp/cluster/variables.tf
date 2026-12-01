variable "name" {
  description = "Cluster name, also the prefix of its service account."
  type        = string
  default     = "tickeasy"
}

variable "project_id" {
  description = "Project of the cluster; used for IAM bindings and Workload Identity."
  type        = string
}

variable "zone" {
  description = "Single zone of the cluster (ADR-0004)."
  type        = string
}

variable "network_id" {
  description = "VPC id from the network module."
  type        = string
}

variable "subnet_id" {
  description = "Private subnet id from the network module."
  type        = string
}

variable "pods_range_name" {
  description = "Secondary range for pods."
  type        = string
}

variable "services_range_name" {
  description = "Secondary range for services."
  type        = string
}

variable "lb_target_tag" {
  description = "Network tag that lets nodes receive load balancer traffic through the firewall."
  type        = string
}

variable "release_channel" {
  description = "GKE release channel."
  type        = string
  default     = "REGULAR"
}

variable "base_machine_type" {
  description = "Machine type of the always-on node pool."
  type        = string
  default     = "e2-standard-2"
}

variable "base_node_count" {
  description = "Fixed size of the base pool (0 in profile peak, whose on-demand pool is core)."
  type        = number
  default     = 2
}

variable "core_machine_type" {
  description = "Machine type of the on-demand pool of profile peak."
  type        = string
  default     = "e2-standard-4"
}

variable "core_node_count" {
  description = "Fixed size of the core pool; 0 keeps it empty."
  type        = number
  default     = 0
}

variable "burst_machine_type" {
  description = "Machine type of the Spot pool added before big sales."
  type        = string
  default     = "e2-standard-4"
}

variable "burst_max_nodes" {
  description = "Autoscaling ceiling of the burst pool; 0 keeps the pool empty and off the autoscaler."
  type        = number
  default     = 0
}

variable "node_disk_size_gb" {
  description = "Boot disk of every node."
  type        = number
  default     = 40
}
