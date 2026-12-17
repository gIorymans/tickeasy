# Production on GCP: ADR-0004, steps of docs/05-deployment/gcp-production-plan.md phase 2.
# var.profile sizes everything (ADR-0004 section 4). Profile `off` keeps only what costs
# storage: buckets, registry (bootstrap stack), the MongoDB and SigNoz disks, Cloudflare settings,
# secrets.

locals {
  profiles = {
    off = {
      running         = false
      k6              = false
      burst_max_nodes = 0
      base_nodes      = 0
      core_nodes      = 0
      pg_tier         = "db-custom-2-4096"
      pg_max_conn     = 200
      redis_gb        = 1
      mongo_machine   = "e2-medium"
      mongo_env       = { MONGO_CACHE_GB = "1.5", MONGO_MEM_LIMIT = "3g" }
      data_machine    = "e2-standard-2"
      data_env        = { KAFKA_HEAP = "1g", KAFKA_MEM_LIMIT = "2g", ES_HEAP = "2g", ES_MEM_LIMIT = "4g" }
    }
    small = {
      running         = true
      k6              = false
      burst_max_nodes = 0
      base_nodes      = 2
      core_nodes      = 0
      pg_tier         = "db-custom-2-4096"
      pg_max_conn     = 200
      redis_gb        = 1
      mongo_machine   = "e2-medium"
      mongo_env       = { MONGO_CACHE_GB = "1.5", MONGO_MEM_LIMIT = "3g" }
      data_machine    = "e2-standard-2"
      data_env        = { KAFKA_HEAP = "1g", KAFKA_MEM_LIMIT = "2g", ES_HEAP = "2g", ES_MEM_LIMIT = "4g" }
    }
    peak = {
      running         = true
      k6              = true
      burst_max_nodes = 4
      base_nodes      = 0
      core_nodes      = 2
      pg_tier         = "db-custom-4-16384"
      pg_max_conn     = 400
      redis_gb        = 5
      mongo_machine   = "e2-standard-2"
      mongo_env       = { MONGO_CACHE_GB = "4", MONGO_MEM_LIMIT = "6g" }
      data_machine    = "e2-standard-4"
      data_env        = { KAFKA_HEAP = "2g", KAFKA_MEM_LIMIT = "4g", ES_HEAP = "4g", ES_MEM_LIMIT = "8g" }
    }
  }

  p       = local.profiles[var.profile]
  running = local.p.running ? 1 : 0

  # While switching between small and peak both on-demand pools run at full size, so pods move
  # to their new nodes before the old ones drain (.github/workflows/infra.yml, ADR-0004 section 8).
  base_nodes = var.on_demand_handover ? 2 : local.p.base_nodes
  core_nodes = var.on_demand_handover ? 2 : local.p.core_nodes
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
  base_node_count     = local.base_nodes
  core_node_count     = local.core_nodes
}

# Profile off stops the instance (only its disk and backups are billed); data stays.
module "postgres" {
  source = "../../modules/gcp/postgres"

  running         = local.p.running
  region          = var.region
  zone            = var.postgres_zone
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

# --- VMs (operator access: SSH through IAP; signoz also on Tailscale for its UI) ---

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
  # OS and images take ~5-6 GB; the rest holds Kafka logs (7 days) and the search index.
  disk_size_gb = 20

  files       = { "compose.yaml" = file("${path.module}/vm/data-compose.yaml") }
  compose_env = local.p.data_env
  compose_secrets = {
    ELASTIC_PASSWORD = random_password.elasticsearch.result
  }

  iap_ssh = true # operators: gcloud compute ssh tickeasy-data --tunnel-through-iap
}

# Accounts, dashboards, alerts and telemetry of SigNoz outlive the VM, like the MongoDB disk.
# Telemetry still ages out by the retention set in the SigNoz UI, also for the time spent off.
resource "google_compute_disk" "signoz" {
  name = "tickeasy-signoz-data"
  zone = var.zone
  type = "pd-balanced"
  size = 20

  lifecycle {
    prevent_destroy = true
    # Both disks were recreated in -b from a snapshot of the -a disk (2026-12-17, GCE_STOCKOUT in -a);
    # the snapshot only matters at creation.
    ignore_changes = [snapshot]
  }
}

module "vm_signoz" {
  source = "../../modules/gcp/vm"
  count  = local.running

  name         = "signoz"
  project_id   = var.project_id
  zone         = var.zone
  subnet_id    = module.network.subnet_id
  machine_type = "e2-highmem-2"
  # OS and SigNoz images take ~8 GB. All SigNoz data is on the persistent disk (default
  # retention; shorten it in the UI if that disk runs low).
  disk_size_gb = 30
  data_disk    = { self_link = google_compute_disk.signoz.self_link }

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

  # Collector logs and ClickHouse queries need a shell, and Tailscale SSH admits only the tailnet
  # owner (phase 7, 2026-11-29): gcloud compute ssh tickeasy-signoz --tunnel-through-iap
  iap_ssh = true
}

# Load generator of ADR-0004 section 11, only in profile peak. Its traffic leaves through Cloud
# NAT, whose IP the load balancer firewall lets in next to Cloudflare's ranges.
module "vm_k6" {
  source = "../../modules/gcp/vm"
  count  = local.p.k6 ? 1 : 0

  name           = "k6"
  project_id     = var.project_id
  zone           = var.zone
  subnet_id      = module.network.subnet_id
  machine_type   = "e2-highcpu-4"
  disk_size_gb   = 20
  boot_disk_type = "pd-standard" # results only; keeps the VM out of the regional SSD quota

  files = { "compose.yaml" = file("${path.module}/vm/k6-compose.yaml") }
  compose_env = {
    DOMAIN = var.domain
    LB_IP  = module.network.lb_ip
  }

  iap_ssh = true # operators: gcloud compute ssh tickeasy-k6 --tunnel-through-iap
}

# --- MongoDB (VM `mongo`, data on a disk kept in every profile) -----------------------------

# The disk outlives the VM: profile off deletes the VM and keeps the data, like the stopped
# Cloud SQL instance. MongoDB is the source of Catalog and of the search index (ADR-0003).
# No scheduled snapshots (cost); take one by hand before risky changes.
resource "google_compute_disk" "mongo" {
  name = "tickeasy-mongo-data"
  zone = var.zone
  type = "pd-balanced"
  size = 10

  lifecycle {
    prevent_destroy = true
    # Both disks were recreated in -b from a snapshot of the -a disk (2026-12-17, GCE_STOCKOUT in -a);
    # the snapshot only matters at creation.
    ignore_changes = [snapshot]
  }
}

# Kept in every profile: the users they belong to live on the disk.
resource "random_password" "mongo" {
  for_each = toset(["root", "catalog"])

  length  = 32
  special = false
}

module "vm_mongo" {
  source = "../../modules/gcp/vm"
  count  = local.running

  name           = "mongo"
  project_id     = var.project_id
  zone           = var.zone
  subnet_id      = module.network.subnet_id
  machine_type   = local.p.mongo_machine
  disk_size_gb   = 20
  boot_disk_type = "pd-standard" # data is on the persistent disk
  data_disk      = { self_link = google_compute_disk.mongo.self_link }

  files = {
    "compose.yaml"                 = file("${path.module}/vm/mongo-compose.yaml")
    "mongo/entrypoint.sh"          = file("${path.module}/../../compose/mongodb/entrypoint.sh")
    "mongo/init-replica.js"        = file("${path.module}/vm/mongo/init-replica.js")
    "mongo/initdb/catalog-user.js" = file("${path.module}/vm/mongo/initdb/catalog-user.js")
  }
  compose_env = local.p.mongo_env
  compose_secrets = {
    ROOT_PASSWORD    = random_password.mongo["root"].result
    CATALOG_PASSWORD = random_password.mongo["catalog"].result
  }

  iap_ssh = true # operators: gcloud compute ssh tickeasy-mongo --tunnel-through-iap
}

# Catalog reads it as SPRING_DATA_MONGODB_URI. The secret stays in every profile (External
# Secrets is bound to it); its value only exists while the VM, and so its IP, does.
resource "google_secret_manager_secret" "mongodb_uri" {
  for_each = toset(["catalog"])

  secret_id = "mongodb-${each.value}-uri"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "mongodb_uri" {
  for_each = local.p.running ? toset(["catalog"]) : toset([])

  secret      = google_secret_manager_secret.mongodb_uri[each.value].id
  secret_data = "mongodb://${each.value}:${random_password.mongo[each.value].result}@${module.vm_mongo[0].private_ip}:27017/${each.value}?authSource=${each.value}&replicaSet=rs0"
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
