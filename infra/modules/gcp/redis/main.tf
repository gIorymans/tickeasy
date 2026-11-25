# Memorystore for Redis of ADR-0004: Standard tier (primary + replica), no cluster mode,
# private IP only, no persistence (waiting room, seat holds, rate limits and cache are transient).

resource "google_redis_instance" "this" {
  name           = var.name
  region         = var.region
  location_id    = var.zone
  tier           = "STANDARD_HA"
  memory_size_gb = var.memory_size_gb
  redis_version  = "REDIS_7_2"

  connect_mode       = "PRIVATE_SERVICE_ACCESS"
  authorized_network = var.network_id
  reserved_ip_range  = var.reserved_ip_range

  # Services read REDIS_PASSWORD. They have no TLS settings for Redis, so traffic stays
  # unencrypted inside the VPC.
  auth_enabled            = true
  transit_encryption_mode = "DISABLED"

  maintenance_policy {
    weekly_maintenance_window {
      day = "MONDAY"
      start_time {
        hours   = 20 # UTC, 03:00 in Vietnam
        minutes = 0
      }
    }
  }
}

resource "google_secret_manager_secret" "auth" {
  secret_id = "redis-auth"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "auth" {
  secret      = google_secret_manager_secret.auth.id
  secret_data = google_redis_instance.this.auth_string
}
