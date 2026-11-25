output "name" {
  description = "Cluster name."
  value       = google_container_cluster.this.name
}

output "location" {
  description = "Cluster zone."
  value       = google_container_cluster.this.location
}

output "dns_endpoint" {
  description = "Control plane DNS endpoint, the only way to reach the API from outside the VPC."
  value       = google_container_cluster.this.control_plane_endpoints_config[0].dns_endpoint_config[0].endpoint
}

output "workload_pool" {
  description = "Workload Identity pool, for binding Kubernetes service accounts to GCP ones."
  value       = google_container_cluster.this.workload_identity_config[0].workload_pool
}

output "node_service_account" {
  description = "Service account of every node."
  value       = google_service_account.nodes.email
}

output "burst_taint" {
  description = "Taint of the burst pool; workloads allowed there tolerate it."
  value       = local.burst_taint
}
