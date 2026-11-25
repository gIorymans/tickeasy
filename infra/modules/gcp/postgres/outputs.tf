output "instance_name" {
  description = "Cloud SQL instance name."
  value       = google_sql_database_instance.this.name
}

output "host" {
  description = "Private IP of the instance."
  value       = google_sql_database_instance.this.private_ip_address
}

output "port" {
  description = "PostgreSQL port."
  value       = 5432
}

output "secret_ref" {
  description = "Secret Manager secret id holding each database user's password, by database."
  value       = { for db, s in google_secret_manager_secret.password : db => s.secret_id }
}
