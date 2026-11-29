variable "name" {
  description = "Prefix for every resource name."
  type        = string
  default     = "tickeasy"
}

variable "region" {
  description = "Region of the subnet, router and NAT."
  type        = string
}

variable "subnet_cidr" {
  description = "Primary range of the private subnet: GKE nodes and VMs."
  type        = string
  default     = "10.10.0.0/20"
}

variable "pods_cidr" {
  description = "Secondary range for GKE pods."
  type        = string
  default     = "10.20.0.0/16"
}

variable "services_cidr" {
  description = "Secondary range for GKE services."
  type        = string
  default     = "10.30.0.0/20"
}

variable "private_services_cidr" {
  description = "Range reserved for Google-managed services on private IP (Cloud SQL, Memorystore)."
  type        = string
  default     = "10.40.0.0/20"
}

variable "lb_target_tag" {
  description = "Network tag of the instances behind the load balancer (GKE nodes)."
  type        = string
  default     = "tickeasy-lb-backend"
}

variable "lb_ports" {
  description = "TCP ports the load balancer exposes."
  type        = list(string)
  default     = ["80", "443"]
}

variable "cloudflare_ipv4_cidrs" {
  description = "Cloudflare edge ranges, from https://www.cloudflare.com/ips-v4. Review when Cloudflare announces a change."
  type        = list(string)
  default = [
    "173.245.48.0/20",
    "103.21.244.0/22",
    "103.22.200.0/22",
    "103.31.4.0/22",
    "141.101.64.0/18",
    "108.162.192.0/18",
    "190.93.240.0/20",
    "188.114.96.0/20",
    "197.234.240.0/22",
    "198.41.128.0/17",
    "162.158.0.0/15",
    "104.16.0.0/13",
    "104.24.0.0/14",
    "172.64.0.0/13",
    "131.0.72.0/22",
  ]
}

variable "nat_min_ports_per_vm" {
  description = "Cloud NAT ports each VM starts with (power of two). 2048 covers the k6 VM's 1,000 connections opened in the same second; ports added on demand arrive too late for such a burst."
  type        = number
  default     = 2048
}

variable "nat_max_ports_per_vm" {
  description = "Cloud NAT ports a VM may grow to with dynamic allocation (power of two); the k6 VM needs one per open connection."
  type        = number
  default     = 16384
}
