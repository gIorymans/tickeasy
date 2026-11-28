# A private VM that runs one Docker Compose project, for the components ADR-0004 keeps off
# managed services (Kafka and Elasticsearch on `data`, MongoDB on `mongo`, SigNoz on `signoz`).
# No public IP, no open port: pods reach it over the VPC, operators over Tailscale SSH or,
# without Tailscale, over SSH through IAP (OS Login).

locals {
  tailscale = var.tailscale_hostname != null

  secret_vars = nonsensitive(toset(keys(var.compose_secrets)))

  # KAFKA_HEAP -> data-kafka-heap
  secret_ids = { for v in local.secret_vars : v => "${var.name}-${lower(replace(v, "_", "-"))}" }

  # The fixed private IP is always available to the compose file (Kafka advertised listener).
  compose_env = merge(var.compose_env, { VM_PRIVATE_IP = google_compute_address.this.address })

  # Line endings are normalised to LF: a Windows checkout (core.autocrlf) would otherwise put
  # CR characters into shell commands and make metadata differ from a Linux (CI) checkout.
  files = { for path, content in var.files : path => replace(content, "\r\n", "\n") }

  startup_script = replace(templatefile("${path.module}/startup.sh.tftpl", {
    project_id         = var.project_id
    project_name       = "tickeasy" # one project per VM; renaming it would orphan running containers
    compose_args       = join(" ", [for f in var.compose_files : "-f ${f}"])
    secret_vars        = local.secret_ids
    tailscale          = local.tailscale
    tailscale_secret   = local.tailscale ? google_secret_manager_secret.tailscale[0].secret_id : ""
    tailscale_hostname = var.tailscale_hostname
    tailscale_tag      = var.tailscale_tag
    data_disk          = var.data_disk != null
  }), "\r\n", "\n")

  vm_roles = [
    "roles/logging.logWriter",
    "roles/monitoring.metricWriter",
  ]
}

resource "google_service_account" "this" {
  account_id   = "tickeasy-vm-${var.name}"
  display_name = "VM ${var.name}"
}

resource "google_project_iam_member" "this" {
  for_each = toset(local.vm_roles)

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.this.email}"
}

# --- Secrets the VM reads at boot ------------------------------------------------------

resource "google_secret_manager_secret" "env" {
  for_each = local.secret_ids

  secret_id = each.value

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "env" {
  for_each = local.secret_ids

  secret      = google_secret_manager_secret.env[each.key].id
  secret_data = var.compose_secrets[each.key]
}

resource "google_secret_manager_secret" "tailscale" {
  count = local.tailscale ? 1 : 0

  secret_id = "${var.name}-tailscale-auth-key"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "tailscale" {
  count = local.tailscale ? 1 : 0

  secret      = google_secret_manager_secret.tailscale[0].id
  secret_data = var.tailscale_auth_key
}

resource "google_secret_manager_secret_iam_member" "this" {
  for_each = merge(
    { for k, s in google_secret_manager_secret.env : k => s.id },
    { for s in google_secret_manager_secret.tailscale : "tailscale" => s.id },
  )

  secret_id = each.value
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.this.email}"
}

# --- VM -------------------------------------------------------------------------------

# Fixed private IP: clients (Kafka advertised listener, OTLP endpoint) keep working when
# the VM is recreated.
resource "google_compute_address" "this" {
  name         = "tickeasy-${var.name}"
  address_type = "INTERNAL"
  subnetwork   = var.subnet_id
  region       = join("-", slice(split("-", var.zone), 0, 2))
}

resource "google_compute_instance" "this" {
  name         = "tickeasy-${var.name}"
  zone         = var.zone
  machine_type = var.machine_type

  allow_stopping_for_update = true

  boot_disk {
    initialize_params {
      image = "ubuntu-os-cloud/ubuntu-2404-lts-amd64"
      size  = var.disk_size_gb
      type  = var.boot_disk_type
    }
  }

  dynamic "attached_disk" {
    for_each = var.data_disk == null ? [] : [var.data_disk]

    content {
      source      = attached_disk.value.self_link
      device_name = "data"
    }
  }

  network_interface {
    subnetwork = var.subnet_id
    network_ip = google_compute_address.this.address
  }

  service_account {
    email  = google_service_account.this.email
    scopes = ["cloud-platform"]
  }

  shielded_instance_config {
    enable_secure_boot = true
  }

  metadata = {
    compose-files  = jsonencode(local.files)
    compose-env    = join("\n", [for k, v in local.compose_env : "${k}=${v}"])
    startup-script = local.startup_script
    # Tailscale SSH, or OS Login through IAP; never project-wide SSH keys.
    block-project-ssh-keys = "true"
    enable-oslogin         = var.iap_ssh ? "TRUE" : "FALSE"
  }

  # Matched by the network module's firewall rule for the IAP TCP forwarding range.
  tags = var.iap_ssh ? ["iap-ssh"] : []

  depends_on = [
    google_secret_manager_secret_version.env,
    google_secret_manager_secret_version.tailscale,
    google_secret_manager_secret_iam_member.this,
  ]
}
