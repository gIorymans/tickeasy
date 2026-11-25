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
