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

# --- VMs (operator access over Tailscale) ---------------------------------------------

module "tailscale" {
  source = "../../modules/common/tailscale"

  description = "tickeasy prod VMs"
  tag         = var.tailscale_tag
}

resource "random_password" "elasticsearch" {
  length  = 32
  special = false
}

module "vm_data" {
  source = "../../modules/gcp/vm"

  name         = "data"
  project_id   = var.project_id
  zone         = var.zone
  subnet_id    = module.network.subnet_id
  machine_type = "e2-standard-2"
  disk_size_gb = 50

  compose_yaml = file("${path.module}/vm/data-compose.yaml")
  compose_env = {
    KAFKA_HEAP      = "1g"
    KAFKA_MEM_LIMIT = "2g"
    ES_HEAP         = "2g"
    ES_MEM_LIMIT    = "4g"
  }
  compose_secrets = {
    ELASTIC_PASSWORD = random_password.elasticsearch.result
  }

  tailscale_auth_key = module.tailscale.auth_key
  tailscale_hostname = "tickeasy-prod-data"
  tailscale_tag      = module.tailscale.tag
}
