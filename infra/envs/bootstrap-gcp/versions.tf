terraform {
  required_version = ">= 1.8"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
  }

  # The bucket is created once with gcloud before the first `tofu init` (see README.md),
  # then adopted into this stack by the import block in main.tf.
  backend "gcs" {
    bucket = "tickeasy-prod-515715-tfstate"
    prefix = "bootstrap-gcp"
  }
}

provider "google" {
  project = var.project_id
  region  = var.region

  # Bills API calls made with user credentials to this project instead of the gcloud SDK project.
  billing_project       = var.project_id
  user_project_override = true

  default_labels = {
    project    = "tickeasy"
    env        = "prod"
    managed_by = "opentofu"
  }
}
