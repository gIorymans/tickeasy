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

variable "boot_disk_type" {
  description = "Boot disk type. pd-standard keeps a VM whose data lives on data_disk out of the regional SSD quota."
  type        = string
  default     = "pd-balanced"
}

variable "data_disk" {
  description = "Persistent disk created outside the module, so it outlives the VM (profile off). Attached as /dev/disk/by-id/google-data, formatted ext4 on first boot and mounted at /mnt/data."
  type        = object({ self_link = string })
  default     = null
}

variable "files" {
  description = "Files of the compose project by path relative to /opt/tickeasy (compose files, mounted configs). Sent as JSON in instance metadata, so the total stays well under 256 KB."
  type        = map(string)
}

variable "compose_files" {
  description = "Compose files passed with -f, in order; relative paths inside them resolve from the first file's directory."
  type        = list(string)
  default     = ["compose.yaml"]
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
  description = "Auth key the VM joins the tailnet with; needed when tailscale_hostname is set."
  type        = string
  sensitive   = true
  default     = null
}

variable "tailscale_hostname" {
  description = "Hostname of the VM in the tailnet; null keeps the VM off Tailscale."
  type        = string
  default     = null
}

variable "tailscale_tag" {
  description = "Tag advertised when joining; must match the auth key."
  type        = string
  default     = null
}

variable "iap_ssh" {
  description = "Allow SSH through IAP with OS Login (`gcloud compute ssh --tunnel-through-iap`)."
  type        = bool
  default     = false
}
