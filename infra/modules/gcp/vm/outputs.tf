output "private_ip" {
  description = "Fixed private IP of the VM."
  value       = google_compute_address.this.address
}

output "instance_name" {
  description = "VM name."
  value       = google_compute_instance.this.name
}

output "secret_refs" {
  description = "Secret Manager secret ids of the compose secrets, by variable name."
  value       = { for k, s in google_secret_manager_secret.env : k => s.secret_id }
}
