# Cloud SQL for PostgreSQL of ADR-0004: private IP only, stopped in profile off. No daily
# backups (cost); only the final backup Cloud SQL takes when the instance is deleted.
# Each service gets its own database and user; passwords live in Secret Manager.

resource "random_id" "suffix" {
  byte_length = 2
}

resource "google_sql_database_instance" "this" {
  name             = "${var.name}-${random_id.suffix.hex}"
  database_version = "POSTGRES_17"
  region           = var.region

  # Profile `off` stops the instance instead of deleting it, so the data must never go with a plan.
  # Turned off only for a deliberate replacement (e.g. a smaller disk, which Cloud SQL cannot shrink).
  deletion_protection = var.deletion_protection

  settings {
    edition           = "ENTERPRISE"
    tier              = var.tier
    activation_policy = var.running ? "ALWAYS" : "NEVER"
    availability_type = "ZONAL"

    disk_type       = "PD_SSD"
    disk_size       = var.disk_size_gb
    disk_autoresize = true

    location_preference {
      zone = var.zone
    }

    ip_configuration {
      ipv4_enabled    = false
      private_network = var.network_id
      ssl_mode        = "ENCRYPTED_ONLY"
    }

    backup_configuration {
      enabled                        = var.daily_backups
      start_time                     = "19:00" # UTC, 02:00 in Vietnam
      point_in_time_recovery_enabled = false

      backup_retention_settings {
        retained_backups = 7
      }
    }

    # Taken when the instance is deleted, kept after it is gone.
    final_backup_config {
      enabled        = true
      retention_days = 30
    }

    maintenance_window {
      day  = 1  # Monday
      hour = 20 # UTC, 03:00 in Vietnam
    }

    database_flags {
      name  = "max_connections"
      value = tostring(var.max_connections)
    }

    insights_config {
      query_insights_enabled = true
    }
  }
}

resource "google_sql_database" "this" {
  for_each = toset(var.databases)

  name     = each.value
  instance = google_sql_database_instance.this.name
}

resource "random_password" "user" {
  for_each = toset(var.databases)

  length  = 32
  special = false
}

resource "google_sql_user" "this" {
  for_each = toset(var.databases)

  name     = each.value
  instance = google_sql_database_instance.this.name
  password = random_password.user[each.value].result

  # Users still owning objects cannot be dropped; the instance deletion removes them anyway.
  deletion_policy = "ABANDON"
}

resource "google_secret_manager_secret" "password" {
  for_each = toset(var.databases)

  secret_id = "postgres-${each.value}-password"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "password" {
  for_each = toset(var.databases)

  secret      = google_secret_manager_secret.password[each.value].id
  secret_data = random_password.user[each.value].result
}
