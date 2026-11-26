# Production on GCP: ADR-0004, steps of docs/05-deployment/gcp-production-plan.md phase 2.
# var.profile sizes everything (ADR-0004 section 4). Profile `off` keeps only what costs
# storage: buckets, registry (bootstrap stack), Atlas paused, Cloudflare settings, secrets.

locals {
  profiles = {
    off = {
      running         = false
      burst_max_nodes = 0
      pg_tier         = "db-custom-2-4096"
      pg_max_conn     = 200
      redis_gb        = 1
      atlas_size      = "M10"
      atlas_paused    = true
      data_machine    = "e2-standard-2"
      data_env        = { KAFKA_HEAP = "1g", KAFKA_MEM_LIMIT = "2g", ES_HEAP = "2g", ES_MEM_LIMIT = "4g" }
    }
    small = {
      running         = true
      burst_max_nodes = 0
      pg_tier         = "db-custom-2-4096"
      pg_max_conn     = 200
      redis_gb        = 1
      atlas_size      = "M10"
      atlas_paused    = false
      data_machine    = "e2-standard-2"
      data_env        = { KAFKA_HEAP = "1g", KAFKA_MEM_LIMIT = "2g", ES_HEAP = "2g", ES_MEM_LIMIT = "4g" }
    }
    peak = {
      running         = true
      burst_max_nodes = 4
      pg_tier         = "db-custom-4-16384"
      pg_max_conn     = 400
      redis_gb        = 5
      atlas_size      = "M20"
      atlas_paused    = false
      data_machine    = "e2-standard-4"
      data_env        = { KAFKA_HEAP = "2g", KAFKA_MEM_LIMIT = "4g", ES_HEAP = "4g", ES_MEM_LIMIT = "8g" }
    }
  }

  p       = local.profiles[var.profile]
  running = local.p.running ? 1 : 0
}

# --- Network (kept in every profile: the stopped Cloud SQL instance needs its VPC) --------

module "network" {
  source = "../../modules/gcp/network"

  region = var.region
}

# --- Compute (gone in profile off) --------------------------------------------------------

module "cluster" {
  source = "../../modules/gcp/cluster"
  count  = local.running

  project_id          = var.project_id
  zone                = var.zone
  network_id          = module.network.network_id
  subnet_id           = module.network.subnet_id
  pods_range_name     = module.network.pods_range_name
  services_range_name = module.network.services_range_name
  lb_target_tag       = module.network.lb_target_tag
  burst_max_nodes     = local.p.burst_max_nodes
}

# Profile off stops the instance (only its disk and backups are billed); data stays.
module "postgres" {
  source = "../../modules/gcp/postgres"

  running         = local.p.running
  region          = var.region
  zone            = var.zone
  network_id      = module.network.network_id
  databases       = ["identity", "catalog", "booking", "payment", "ticketing", "analytics", "notification"]
  tier            = local.p.pg_tier
  max_connections = local.p.pg_max_conn

  # The private IP comes from the Private Service Access peering made by the network module.
  depends_on = [module.network]
}

module "redis" {
  source = "../../modules/gcp/redis"
  count  = local.running

  region            = var.region
  zone              = var.zone
  network_id        = module.network.network_id
  reserved_ip_range = module.network.private_services_range_name
  memory_size_gb    = local.p.redis_gb

  depends_on = [module.network]
}

# --- Storage (kept in every profile) ------------------------------------------------------

module "storage" {
  source = "../../modules/gcp/storage"

  project_id      = var.project_id
  region          = var.region
  private_buckets = ["identity-private", "analytics-private"]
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
  count  = local.running

  name         = "data"
  project_id   = var.project_id
  zone         = var.zone
  subnet_id    = module.network.subnet_id
  machine_type = local.p.data_machine
  disk_size_gb = 50

  files       = { "compose.yaml" = file("${path.module}/vm/data-compose.yaml") }
  compose_env = local.p.data_env
  compose_secrets = {
    ELASTIC_PASSWORD = random_password.elasticsearch.result
  }

  tailscale_auth_key = module.tailscale.auth_key
  tailscale_hostname = "tickeasy-prod-data"
  tailscale_tag      = module.tailscale.tag
}

module "vm_signoz" {
  source = "../../modules/gcp/vm"
  count  = local.running

  name         = "signoz"
  project_id   = var.project_id
  zone         = var.zone
  subnet_id    = module.network.subnet_id
  machine_type = "e2-highmem-2"
  disk_size_gb = 100

  # infra/signoz as on dev: the generated deployment plus the ClickHouse logging fragment,
  # with the production override in place of the dev one.
  files = merge(
    { for f in fileset("${path.module}/../../signoz", "pours/deployment/**") : f => file("${path.module}/../../signoz/${f}") },
    {
      "clickhouse/dev-logging.xml" = file("${path.module}/../../signoz/clickhouse/dev-logging.xml")
      "compose.override.yaml"      = file("${path.module}/vm/signoz-override.yaml")
    },
  )
  compose_files = ["pours/deployment/compose.yaml", "compose.override.yaml"]

  tailscale_auth_key = module.tailscale.auth_key
  tailscale_hostname = "tickeasy-prod-signoz"
  tailscale_tag      = module.tailscale.tag
}

# --- MongoDB Atlas (paused in profile off) ----------------------------------------------

module "atlas" {
  source = "../../modules/common/atlas"

  org_id        = var.atlas_org_id
  provider_name = "GCP"
  region_name   = "SOUTHEASTERN_ASIA_PACIFIC" # Atlas name of GCP asia-southeast1 (Singapore)
  instance_size = local.p.atlas_size
  paused        = local.p.atlas_paused
  allowed_cidrs = local.p.running ? { nat = "${module.network.nat_ip}/32" } : {}
  databases     = ["catalog"]
}

# Catalog reads it as SPRING_DATA_MONGODB_URI (wired in phase 3).
resource "google_secret_manager_secret" "mongodb_uri" {
  for_each = toset(["catalog"])

  secret_id = "mongodb-${each.value}-uri"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "mongodb_uri" {
  for_each = toset(["catalog"])

  secret      = google_secret_manager_secret.mongodb_uri[each.value].id
  secret_data = module.atlas.uris[each.value]
}

# --- Cloudflare (settings kept in every profile; DNS records only while running) ----------

module "cloudflare" {
  source = "../../modules/common/cloudflare"

  zone_id     = var.cloudflare_zone_id
  domain      = var.domain
  dns_enabled = local.p.running
  lb_ip       = local.p.running ? module.network.lb_ip : null
  nat_ip      = local.p.running ? module.network.nat_ip : null
}

# Origin certificate for Traefik, synced into the cluster by External Secrets (phase 3).
resource "google_secret_manager_secret" "origin_tls" {
  for_each = toset(["crt", "key"])

  secret_id = "origin-tls-${each.value}"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "origin_tls" {
  for_each = toset(["crt", "key"])

  secret      = google_secret_manager_secret.origin_tls[each.value].id
  secret_data = each.value == "crt" ? module.cloudflare.origin_certificate : module.cloudflare.origin_private_key
}

# --- State moves (profiles added count; network and postgres later dropped it again) ----------------------------------------------

moved {
  from = module.network[0]
  to   = module.network
}

moved {
  from = module.cluster
  to   = module.cluster[0]
}

moved {
  from = module.postgres[0]
  to   = module.postgres
}

moved {
  from = module.redis
  to   = module.redis[0]
}

moved {
  from = module.vm_data
  to   = module.vm_data[0]
}

moved {
  from = module.vm_signoz
  to   = module.vm_signoz[0]
}
