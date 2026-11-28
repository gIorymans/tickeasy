locals {
  state_bucket = "${var.project_id}-tfstate"

  services = [
    "artifactregistry.googleapis.com",
    "cloudbuild.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "compute.googleapis.com",
    "container.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "orgpolicy.googleapis.com",
    "redis.googleapis.com",
    "secretmanager.googleapis.com",
    "servicenetworking.googleapis.com",
    "serviceusage.googleapis.com",
    "sqladmin.googleapis.com",
    "storage.googleapis.com",
    "sts.googleapis.com",
  ]

  # What the pipeline needs to build every production resource of ADR-0004.
  # projectIamAdmin lets it grant roles, so only this repository may impersonate it.
  deployer_roles = [
    "roles/artifactregistry.admin",
    "roles/cloudsql.admin",
    "roles/compute.admin",
    "roles/container.admin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.serviceAccountUser",
    "roles/redis.admin",
    "roles/resourcemanager.projectIamAdmin",
    "roles/secretmanager.admin",
    "roles/servicenetworking.networksAdmin",
    "roles/serviceusage.serviceUsageAdmin",
    "roles/storage.admin",
    # storage.admin leaves out HMAC keys; the storage module owns one for Catalog.
    "roles/storage.hmacKeyAdmin",
  ]
}

# --- APIs ---------------------------------------------------------------------

resource "google_project_service" "this" {
  for_each = toset(local.services)

  service = each.value
  # Never switch APIs off on destroy: other stacks depend on them.
  disable_on_destroy = false
}

# --- State bucket ---------------------------------------------------------------

import {
  to = google_storage_bucket.state
  id = "tickeasy-prod-515715-tfstate"
}

resource "google_storage_bucket" "state" {
  name     = local.state_bucket
  location = var.region

  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  # Keep the 20 latest previous versions of each state file.
  lifecycle_rule {
    condition {
      num_newer_versions = 20
      with_state         = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}

# --- Container registry ---------------------------------------------------------

resource "google_artifact_registry_repository" "images" {
  location      = var.region
  repository_id = "tickeasy"
  description   = "Tickeasy application images"
  format        = "DOCKER"

  # A tag names one build for good: pushing it again is refused. A rebuilt image under a deployed
  # tag never reaches the pods (Helm sees no change, nodes keep the cached image), so a fix ships
  # as a new commit instead (docs/05-deployment/story.md).
  docker_config {
    immutable_tags = true
  }

  cleanup_policy_dry_run = false

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = var.image_keep_count
    }
  }

  # Everything outside the kept set is deleted once it is a week old.
  cleanup_policies {
    id     = "delete-old"
    action = "DELETE"
    condition {
      tag_state  = "ANY"
      older_than = "604800s"
    }
  }

  depends_on = [google_project_service.this]
}

# --- Manual image builds (Cloud Build) ----------------------------------------------
# `gcloud builds submit --config deploy/cloudbuild.yaml` builds every image from a local checkout
# when GitHub Actions is not the way (first install, a branch not on main yet). The build runs as
# this account, which can only push images and write its logs.

resource "google_service_account" "builder" {
  account_id   = "tickeasy-builder"
  display_name = "Cloud Build image builder"

  depends_on = [google_project_service.this]
}

resource "google_project_iam_member" "builder" {
  for_each = toset(["roles/artifactregistry.writer", "roles/logging.logWriter"])

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.builder.email}"
}

# Source archives uploaded by `gcloud builds submit`, removed after a week.
resource "google_storage_bucket" "build_source" {
  name     = "${var.project_id}-build-source"
  location = var.region

  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = true

  lifecycle_rule {
    condition {
      age = 7
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_iam_member" "builder_source" {
  bucket = google_storage_bucket.build_source.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.builder.email}"
}

# --- GitHub Actions identity ------------------------------------------------------

resource "google_service_account" "deployer" {
  account_id   = "github-deployer"
  display_name = "GitHub Actions deployer"
  description  = "Impersonated by GitHub Actions through Workload Identity Federation."

  depends_on = [google_project_service.this]
}

resource "google_project_iam_member" "deployer" {
  for_each = toset(local.deployer_roles)

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# A deleted pool stays reserved for 30 days: recreating it with the same id fails in that window.
resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"

  depends_on = [google_project_service.this]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "tickeasy-repo"
  display_name                       = "Tickeasy repository"

  attribute_mapping = {
    "google.subject"        = "assertion.sub"
    "attribute.repository"  = "assertion.repository"
    "attribute.ref"         = "assertion.ref"
    "attribute.environment" = "assertion.environment"
  }

  # Tokens from any other repository are rejected before reaching IAM.
  attribute_condition = "assertion.repository == '${var.github_repository}'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "deployer_wif" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repository}"
}

# The deployer reads and writes every stack's state.
resource "google_storage_bucket_iam_member" "deployer_state" {
  bucket = google_storage_bucket.state.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.deployer.email}"
}

# --- Organization policy exceptions -------------------------------------------------
# New organizations forbid service account keys. Production needs exactly one: the HMAC key
# that Catalog uses to reach GCS through the S3 API (ADR-0004). The exception covers this
# project only; the key itself is limited to two buckets and kept in Secret Manager.

resource "google_org_policy_policy" "allow_sa_keys" {
  name   = "projects/${var.project_id}/policies/iam.disableServiceAccountKeyCreation"
  parent = "projects/${var.project_id}"

  spec {
    rules {
      enforce = "FALSE"
    }
  }

  depends_on = [google_project_service.this]
}
