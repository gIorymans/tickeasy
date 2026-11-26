# Values for the GitHub variables listed in README.md. None of them is a secret.

output "github_variables" {
  description = "Set each entry as a variable of the GitHub Environment `production`."
  value = {
    GCP_PROJECT_ID                 = var.project_id
    GCP_REGION                     = var.region
    GCP_WORKLOAD_IDENTITY_PROVIDER = google_iam_workload_identity_pool_provider.github.name
    GCP_SERVICE_ACCOUNT            = google_service_account.deployer.email
    GCP_REGISTRY                   = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
    TF_STATE_BUCKET                = google_storage_bucket.state.name
  }
}

output "cloud_build" {
  description = "Service account and source bucket for `gcloud builds submit` (deploy/README.md)."
  value = {
    service_account = google_service_account.builder.id
    source_bucket   = google_storage_bucket.build_source.name
  }
}
