output "nat_ip" {
  description = "Static outbound IP of the VPC."
  value       = module.network.nat_ip
}
