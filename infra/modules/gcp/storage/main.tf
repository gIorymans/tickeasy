# Object storage of ADR-0004 on GCS, used through the S3 API with an HMAC key.
# Buckets survive profile `off`; force_destroy stays off so a destroy never empties them.

resource "google_storage_bucket" "assets" {
  name     = "${var.project_id}-catalog-assets"
  location = var.region

  uniform_bucket_level_access = true
  # Banners are public: CATALOG_ASSET_BASE_URL points straight at this bucket.
  public_access_prevention = "inherited"
}

resource "google_storage_bucket_iam_member" "assets_public_read" {
  bucket = google_storage_bucket.assets.name
  role   = "roles/storage.objectViewer"
  member = "allUsers"
}

resource "google_storage_bucket" "backups" {
  name     = "${var.project_id}-backups"
  location = var.region

  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  # pg_dump files under postgres/<yyyy-mm-dd>/ are kept 30 days.
  lifecycle_rule {
    condition {
      age = var.backup_retention_days
    }
    action {
      type = "Delete"
    }
  }
}

# Private uploads of services (Identity documents, Analytics exports), read through
# presigned URLs only.
resource "google_storage_bucket" "private" {
  for_each = toset(var.private_buckets)

  name     = "${var.project_id}-${each.value}"
  location = var.region

  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
}

# --- S3 API access ------------------------------------------------------------------
# One service account owns the HMAC key; it can read and write these buckets and nothing else.

resource "google_service_account" "storage" {
  account_id   = "tickeasy-storage"
  display_name = "Object storage (S3 API)"
}

resource "google_storage_bucket_iam_member" "storage_rw" {
  for_each = merge(
    {
      assets  = google_storage_bucket.assets.name
      backups = google_storage_bucket.backups.name
    },
    { for k, b in google_storage_bucket.private : k => b.name },
  )

  bucket = each.value
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.storage.email}"
}

# The MinIO client reads bucket metadata (HEAD bucket, ?location) before object calls, which needs
# storage.buckets.get; objectAdmin alone answers "Access denied".
resource "google_storage_bucket_iam_member" "storage_bucket_read" {
  for_each = merge(
    {
      assets  = google_storage_bucket.assets.name
      backups = google_storage_bucket.backups.name
    },
    { for k, b in google_storage_bucket.private : k => b.name },
  )

  bucket = each.value
  role   = "roles/storage.legacyBucketReader"
  member = "serviceAccount:${google_service_account.storage.email}"
}

resource "google_storage_hmac_key" "storage" {
  service_account_email = google_service_account.storage.email
}

resource "google_secret_manager_secret" "hmac" {
  for_each = toset(["access-key", "secret-key"])

  secret_id = "storage-hmac-${each.value}"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "hmac" {
  for_each = {
    access-key = google_storage_hmac_key.storage.access_id
    secret-key = google_storage_hmac_key.storage.secret
  }

  secret      = google_secret_manager_secret.hmac[each.key].id
  secret_data = each.value
}
