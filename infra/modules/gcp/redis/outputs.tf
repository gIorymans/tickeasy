output "host" {
  description = "Private IP of the primary endpoint."
  value       = google_redis_instance.this.host
}

output "port" {
  description = "Redis port."
  value       = google_redis_instance.this.port
}

output "secret_ref" {
  description = "Secret Manager secret id holding the AUTH string."
  value       = google_secret_manager_secret.auth.secret_id
}
