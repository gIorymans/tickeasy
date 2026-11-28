# Outputs of running components are null in profile off.

output "profile" {
  description = "Profile this state was applied with."
  value       = var.profile
}

output "nat_ip" {
  description = "Static outbound IP of the VPC."
  value       = module.network.nat_ip
}

output "lb_ip" {
  description = "Static IP of the load balancer; Cloudflare DNS points here."
  value       = module.network.lb_ip
}

output "cluster_name" {
  description = "GKE cluster name."
  value       = try(module.cluster[0].name, null)
}

output "cluster_credentials_command" {
  description = "Writes a kubeconfig entry that reaches the cluster through its DNS endpoint."
  value       = try("gcloud container clusters get-credentials ${module.cluster[0].name} --location ${module.cluster[0].location} --project ${var.project_id} --dns-endpoint", null)
}

output "postgres_host" {
  description = "Private IP of Cloud SQL."
  value       = module.postgres.host
}

output "postgres_instance" {
  description = "Cloud SQL instance name."
  value       = module.postgres.instance_name
}

output "redis_host" {
  description = "Private IP of Memorystore."
  value       = try(module.redis[0].host, null)
}

output "storage_buckets" {
  description = "Catalog assets bucket, its public base URL, and the backups bucket."
  value = {
    assets          = module.storage.assets_bucket
    assets_base_url = module.storage.assets_base_url
    backups         = module.storage.backups_bucket
  }
}

output "vm_data_ip" {
  description = "Fixed private IP of VM data: Kafka on 9094, Elasticsearch on 9200."
  value       = try(module.vm_data[0].private_ip, null)
}

output "vm_signoz_ip" {
  description = "Fixed private IP of VM signoz: OTLP gRPC 4317, OTLP HTTP 4318, UI 8080 (UI over Tailscale)."
  value       = try(module.vm_signoz[0].private_ip, null)
}

output "vm_mongo_ip" {
  description = "Fixed private IP of VM mongo: MongoDB replica set rs0 on 27017; connection strings are in Secret Manager mongodb-<db>-uri."
  value       = try(module.vm_mongo[0].private_ip, null)
}

output "cloudflare_ipv4_cidrs" {
  description = "Cloudflare edge ranges; Traefik trusts their X-Forwarded-* headers."
  value       = module.network.cloudflare_ipv4_cidrs
}

output "external_secrets_gsa" {
  description = "Service account the External Secrets controller impersonates through Workload Identity."
  value       = google_service_account.external_secrets.email
}
