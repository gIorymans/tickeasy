terraform {
  required_version = ">= 1.8"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
    tailscale = {
      source  = "tailscale/tailscale"
      version = "~> 0.29"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
    tls = {
      source  = "hashicorp/tls"
      version = "~> 4.0"
    }
  }

  # Bucket created by infra/envs/bootstrap-gcp.
  backend "gcs" {
    bucket = "tickeasy-prod-515715-tfstate"
    prefix = "prod-gcp"
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone

  # Bills API calls made with user credentials to this project instead of the gcloud SDK project.
  billing_project       = var.project_id
  user_project_override = true

  default_labels = {
    project    = "tickeasy"
    env        = "prod"
    managed_by = "opentofu"
  }
}

# Production OAuth client of the tailnet: auth_keys scope with var.tailscale_tag only, so it
# cannot mint keys for dev. Values come from secrets.auto.tfvars (local, gitignored) or
# TF_VAR_tailscale_oauth_client_id / TF_VAR_tailscale_oauth_client_secret (CI).
provider "tailscale" {
  oauth_client_id     = var.tailscale_oauth_client_id
  oauth_client_secret = var.tailscale_oauth_client_secret
  tailnet             = "-"
}

# Zone-scoped API token: DNS Edit, Zone Settings Edit, Zone WAF Edit, SSL and Certificates Edit.
provider "cloudflare" {
  api_token = var.cloudflare_api_token
}
