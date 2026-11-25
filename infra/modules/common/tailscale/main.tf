# Auth key that production VMs use to join the tailnet for operator access (ADR-0004).
# Reusable so a recreated VM can join again; ephemeral so a destroyed VM leaves the
# tailnet on its own and its successor keeps the same hostname.

terraform {
  required_version = ">= 1.8"

  required_providers {
    tailscale = {
      source  = "tailscale/tailscale"
      version = "~> 0.29"
    }
  }
}

variable "description" {
  description = "Label of the key in the Tailscale admin console."
  type        = string
}

variable "tag" {
  description = "Tag applied to every node that joins with the key; must be in tagOwners and allowed for the OAuth client."
  type        = string
}

variable "expiry_days" {
  description = "Key lifetime; an expired key is recreated on the next apply."
  type        = number
  default     = 90
}

resource "tailscale_tailnet_key" "this" {
  description         = var.description
  reusable            = true
  ephemeral           = true
  preauthorized       = true
  expiry              = var.expiry_days * 86400
  tags                = [var.tag]
  recreate_if_invalid = "always"
}

output "auth_key" {
  description = "Auth key for `tailscale up`."
  value       = tailscale_tailnet_key.this.key
  sensitive   = true
}

output "tag" {
  description = "Tag the nodes carry."
  value       = var.tag
}
