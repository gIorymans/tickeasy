output "nat_ip" {
  description = "Static outbound IP of the VPC."
  value       = module.network.nat_ip
}

output "cluster_name" {
  description = "GKE cluster name."
  value       = module.cluster.name
}

output "cluster_credentials_command" {
  description = "Writes a kubeconfig entry that reaches the cluster through its DNS endpoint."
  value       = "gcloud container clusters get-credentials ${module.cluster.name} --location ${module.cluster.location} --project ${var.project_id} --dns-endpoint"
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
  value       = module.redis.host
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
  value       = module.vm_data.private_ip
}

output "vm_signoz_ip" {
  description = "Fixed private IP of VM signoz: OTLP gRPC 4317, OTLP HTTP 4318, UI 8080 (UI over Tailscale)."
  value       = module.vm_signoz.private_ip
}

output "atlas_srv_host" {
  description = "MongoDB Atlas SRV host; full connection strings are in Secret Manager mongodb-<db>-uri."
  value       = module.atlas.srv_host
}
