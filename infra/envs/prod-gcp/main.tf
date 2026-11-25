# Production on GCP: ADR-0004, steps of docs/05-deployment/gcp-production-plan.md phase 2.

module "network" {
  source = "../../modules/gcp/network"

  region = var.region
}

module "cluster" {
  source = "../../modules/gcp/cluster"

  project_id          = var.project_id
  zone                = var.zone
  network_id          = module.network.network_id
  subnet_id           = module.network.subnet_id
  pods_range_name     = module.network.pods_range_name
  services_range_name = module.network.services_range_name
  lb_target_tag       = module.network.lb_target_tag
}
