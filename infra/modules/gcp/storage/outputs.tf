output "endpoint" {
  description = "S3-compatible endpoint (MINIO_ENDPOINT)."
  value       = "https://storage.googleapis.com"
}

output "assets_bucket" {
  description = "Bucket of Catalog banners (MINIO_CATALOG_BUCKET)."
  value       = google_storage_bucket.assets.name
}

output "assets_base_url" {
  description = "Public base URL of banners (CATALOG_ASSET_BASE_URL)."
  value       = "https://storage.googleapis.com/${google_storage_bucket.assets.name}"
}

output "backups_bucket" {
  description = "Bucket of pg_dump backups."
  value       = google_storage_bucket.backups.name
}

output "secret_ref" {
  description = "Secret Manager secret ids of the HMAC key."
  value       = { for k, s in google_secret_manager_secret.hmac : k => s.secret_id }
}

output "private_buckets" {
  description = "Private service buckets by name (MINIO_<SERVICE>_BUCKET)."
  value       = { for k, b in google_storage_bucket.private : k => b.name }
}
