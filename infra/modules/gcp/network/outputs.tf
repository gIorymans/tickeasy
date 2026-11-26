output "network_id" {
  description = "VPC id."
  value       = google_compute_network.this.id
}

output "network_name" {
  description = "VPC name."
  value       = google_compute_network.this.name
}

output "subnet_id" {
  description = "Private subnet id."
  value       = google_compute_subnetwork.private.id
}

output "subnet_name" {
  description = "Private subnet name."
  value       = google_compute_subnetwork.private.name
}

output "pods_range_name" {
  description = "Secondary range name for GKE pods."
  value       = "pods"
}

output "services_range_name" {
  description = "Secondary range name for GKE services."
  value       = "services"
}

output "nat_ip" {
  description = "Static outbound IP: allowlist it in Atlas and the Cloudflare WAF."
  value       = google_compute_address.nat.address
}

output "lb_target_tag" {
  description = "Tag GKE nodes must carry to receive load balancer traffic."
  value       = var.lb_target_tag
}

output "private_services_connection" {
  description = "Peering that Cloud SQL and Memorystore depend on."
  value       = google_service_networking_connection.private_services.id
}

output "private_services_range_name" {
  description = "Reserved range that Memorystore takes its IP from."
  value       = google_compute_global_address.private_services.name
}

output "lb_ip" {
  description = "Static external IP for the load balancer (Traefik Service loadBalancerIP)."
  value       = google_compute_address.lb.address
}

output "cloudflare_ipv4_cidrs" {
  description = "Cloudflare edge ranges allowed to the load balancer; the ingress trusts their forwarded headers."
  value       = var.cloudflare_ipv4_cidrs
}
