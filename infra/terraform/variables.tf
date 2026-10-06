variable "region" {
  type    = string
  default = "ap-southeast-1"
}

variable "aws_profile" {
  type    = string
  default = "tickeasy-terraform"
}

variable "instance_type" {
  type    = string
  default = "t3.xlarge"
}

variable "root_volume_gb" {
  type    = number
  default = 30
}

variable "data_volume_gb" {
  type    = number
  default = 100
}

# Name the server gets on the tailnet (MagicDNS).
variable "hostname" {
  type    = string
  default = "tickeasy-dev"
}

# Must exist in tagOwners of the Tailscale policy and be allowed for the OAuth client.
variable "tailscale_tag" {
  type    = string
  default = "tag:dev-server"
}

variable "tailscale_oauth_client_id" {
  type      = string
  sensitive = true
}

variable "tailscale_oauth_client_secret" {
  type      = string
  sensitive = true
}
