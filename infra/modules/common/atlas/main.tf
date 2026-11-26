# MongoDB Atlas of ADR-0004: a replica set (3 nodes) on the same cloud and region as the
# cluster, cloud backup on, reachable only from the NAT IP. Catalog is the only user.

variable "org_id" {
  description = "Atlas organization."
  type        = string
}

variable "project_name" {
  description = "Atlas project created for production."
  type        = string
  default     = "tickeasy-prod"
}

variable "cluster_name" {
  description = "Cluster name; part of the connection string."
  type        = string
  default     = "tickeasy"
}

variable "provider_name" {
  description = "Cloud of the cluster nodes (GCP or AWS), same as the application."
  type        = string
}

variable "region_name" {
  description = "Atlas region name, which differs from the cloud's own: GCP asia-southeast1 is SOUTHEASTERN_ASIA_PACIFIC."
  type        = string
}

variable "instance_size" {
  description = "Cluster tier (M10 for profile small, M20 for peak)."
  type        = string
  default     = "M10"
}

variable "paused" {
  description = "Pause the cluster (profile off). Atlas only pauses a cluster that has run for 60 minutes."
  type        = bool
  default     = false
}

variable "allowed_cidrs" {
  description = "CIDRs allowed to connect, keyed by a static name (the NAT IP). Keys stay known at plan time while the IPs may not be."
  type        = map(string)
}

variable "databases" {
  description = "One database user with readWrite on the database of the same name, per entry."
  type        = list(string)
}

resource "mongodbatlas_project" "this" {
  name   = var.project_name
  org_id = var.org_id
}

resource "mongodbatlas_advanced_cluster" "this" {
  project_id             = mongodbatlas_project.this.id
  name                   = var.cluster_name
  cluster_type           = "REPLICASET"
  mongo_db_major_version = "8.0"
  backup_enabled         = true
  paused                 = var.paused

  replication_specs = [{
    region_configs = [{
      provider_name = var.provider_name
      region_name   = var.region_name
      priority      = 7
      electable_specs = {
        instance_size = var.instance_size
        node_count    = 3
      }
    }]
  }]
}

resource "mongodbatlas_project_ip_access_list" "this" {
  for_each = var.allowed_cidrs

  project_id = mongodbatlas_project.this.id
  cidr_block = each.value
  comment    = "Cloud NAT of the production VPC"
}

resource "random_password" "user" {
  for_each = toset(var.databases)

  length  = 32
  special = false
}

resource "mongodbatlas_database_user" "this" {
  for_each = toset(var.databases)

  project_id         = mongodbatlas_project.this.id
  auth_database_name = "admin"
  username           = each.value
  password           = random_password.user[each.value].result

  roles {
    role_name     = "readWrite"
    database_name = each.value
  }

  scopes {
    name = mongodbatlas_advanced_cluster.this.name
    type = "CLUSTER"
  }
}

locals {
  # mongodb+srv://tickeasy.xxxxx.mongodb.net
  srv = mongodbatlas_advanced_cluster.this.connection_strings.standard_srv
}

output "srv_host" {
  description = "Host part of the SRV connection string."
  value       = trimprefix(local.srv, "mongodb+srv://")
}

output "uris" {
  description = "Full connection string per database, with credentials (SPRING_DATA_MONGODB_URI)."
  sensitive   = true
  value = {
    for db in var.databases : db => format(
      "mongodb+srv://%s:%s@%s/%s?retryWrites=true&w=majority&authSource=admin",
      db, random_password.user[db].result, trimprefix(local.srv, "mongodb+srv://"), db,
    )
  }
}
