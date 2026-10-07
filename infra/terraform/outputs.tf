output "instance_id" {
  value = aws_instance.dev.id
}

output "hostname" {
  description = "Tailscale MagicDNS name of the server."
  value       = var.hostname
}

output "passwords" {
  description = "Generated service credentials (same values as /opt/tickeasy/compose/.env on the server)."
  value       = { for k, v in random_password.service : k => v.result }
  sensitive   = true
}
