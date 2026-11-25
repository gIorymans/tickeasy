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

module "postgres" {
  source = "../../modules/gcp/postgres"

  region     = var.region
  zone       = var.zone
  network_id = module.network.network_id
  databases  = ["identity", "catalog", "booking", "payment", "ticketing", "analytics", "notification"]

  # The private IP comes from the Private Service Access peering made by the network module.
  depends_on = [module.network]
}

module "redis" {
  source = "../../modules/gcp/redis"

  region            = var.region
  zone              = var.zone
  network_id        = module.network.network_id
  reserved_ip_range = module.network.private_services_range_name

  depends_on = [module.network]
}

module "storage" {
  source = "../../modules/gcp/storage"

  project_id = var.project_id
  region     = var.region
}
