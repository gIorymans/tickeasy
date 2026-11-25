variable "name" {
  description = "VM name; also the prefix of its service account and secrets."
  type        = string
}

variable "project_id" {
  description = "Project id; the startup script reads secrets from it."
  type        = string
}

variable "zone" {
  description = "Zone of the VM."
  type        = string
}

variable "subnet_id" {
  description = "Private subnet; the VM gets no public IP and goes out through Cloud NAT."
  type        = string
}

variable "machine_type" {
  description = "Machine type."
  type        = string
}

variable "disk_size_gb" {
  description = "Boot disk size; Docker images and volumes live on it."
  type        = number
  default     = 50
}

variable "compose_yaml" {
  description = "Docker Compose file the VM runs."
  type        = string
}

variable "compose_env" {
  description = "Plain values written to the .env file next to the compose file. VM_PRIVATE_IP is always added."
  type        = map(string)
  default     = {}
}

variable "compose_secrets" {
  description = "Secret values for the .env file, by variable name. Each gets its own Secret Manager secret `<name>-<var-in-kebab-case>`; the VM reads it at boot."
  type        = map(string)
  default     = {}
  sensitive   = true
}

variable "tailscale_auth_key" {
  description = "Auth key the VM joins the tailnet with."
  type        = string
  sensitive   = true
}

variable "tailscale_hostname" {
  description = "Hostname of the VM in the tailnet."
  type        = string
}

variable "tailscale_tag" {
  description = "Tag advertised when joining; must match the auth key."
  type        = string
}
