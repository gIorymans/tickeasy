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
