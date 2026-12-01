# GKE Standard, zonal, of ADR-0004 section 2.
# Nodes have no public IP and reach the Internet through Cloud NAT. The control plane has
# no public IP endpoint: kubectl and CI go through its DNS endpoint, authorised by IAM only.

locals {
  # The role Google recommends for node service accounts, plus image pulls.
  node_roles = [
    "roles/container.defaultNodeServiceAccount",
    "roles/artifactregistry.reader",
  ]

  burst_taint = {
    key    = "tickeasy.io/burst"
    value  = "true"
    effect = "NO_SCHEDULE"
  }
}

resource "google_service_account" "nodes" {
  account_id   = "${var.name}-gke-nodes"
  display_name = "GKE nodes"
}

resource "google_project_iam_member" "nodes" {
  for_each = toset(local.node_roles)

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.nodes.email}"
}

resource "google_container_cluster" "this" {
  name     = var.name
  location = var.zone

  network         = var.network_id
  subnetwork      = var.subnet_id
  networking_mode = "VPC_NATIVE"

  # Dataplane V2: eBPF networking with NetworkPolicy built in.
  datapath_provider = "ADVANCED_DATAPATH"

  ip_allocation_policy {
    cluster_secondary_range_name  = var.pods_range_name
    services_secondary_range_name = var.services_range_name
  }

  private_cluster_config {
    enable_private_nodes    = true
    enable_private_endpoint = true
  }

  # Required with a private endpoint. No CIDR blocks: the IP endpoint accepts only the VPC.
  master_authorized_networks_config {
    gcp_public_cidrs_access_enabled = false
  }

  control_plane_endpoints_config {
    dns_endpoint_config {
      allow_external_traffic = true
    }
  }

  release_channel {
    channel = var.release_channel
  }

  # Pods use Google APIs (Secret Manager, GCS) as their own service accounts, never the node's.
  workload_identity_config {
    workload_pool = "${var.project_id}.svc.id.goog"
  }

  # SigNoz holds application telemetry; Cloud Logging and Monitoring only get the system
  # components, which stays inside the free allotment.
  logging_config {
    enable_components = ["SYSTEM_COMPONENTS"]
  }

  monitoring_config {
    enable_components = ["SYSTEM_COMPONENTS"]
    managed_prometheus {
      enabled = false
    }
  }

  # Node pools are managed below; GKE still needs a default pool to create the cluster.
  remove_default_node_pool = true
  initial_node_count       = 1

  # Profile `off` destroys the cluster.
  deletion_protection = false

  depends_on = [google_project_iam_member.nodes]
}

resource "google_container_node_pool" "base" {
  name       = "base"
  cluster    = google_container_cluster.this.id
  location   = var.zone
  node_count = var.base_node_count

  management {
    auto_repair  = true
    auto_upgrade = true
  }

  node_config {
    machine_type    = var.base_machine_type
    disk_type       = "pd-balanced"
    disk_size_gb    = var.node_disk_size_gb
    service_account = google_service_account.nodes.email
    oauth_scopes    = ["https://www.googleapis.com/auth/cloud-platform"]
    tags            = [var.lb_target_tag]

    labels = {
      "tickeasy.io/pool" = "base"
    }

    workload_metadata_config {
      mode = "GKE_METADATA"
    }

    shielded_instance_config {
      enable_secure_boot = true
    }
  }
}

# On-demand pool of profile peak (ADR-0004 section 4): every component keeps one replica here, so
# the purchase path keeps serving when Google reclaims Spot nodes. Profile small leaves it empty.
resource "google_container_node_pool" "core" {
  name       = "core"
  cluster    = google_container_cluster.this.id
  location   = var.zone
  node_count = var.core_node_count

  management {
    auto_repair  = true
    auto_upgrade = true
  }

  node_config {
    machine_type    = var.core_machine_type
    disk_type       = "pd-balanced"
    disk_size_gb    = var.node_disk_size_gb
    service_account = google_service_account.nodes.email
    oauth_scopes    = ["https://www.googleapis.com/auth/cloud-platform"]
    tags            = [var.lb_target_tag]

    labels = {
      "tickeasy.io/pool" = "core"
    }

    workload_metadata_config {
      mode = "GKE_METADATA"
    }

    shielded_instance_config {
      enable_secure_boot = true
    }
  }
}

resource "google_container_node_pool" "burst" {
  name     = "burst"
  cluster  = google_container_cluster.this.id
  location = var.zone

  # Empty unless a profile raises burst_max_nodes; then the autoscaler adds Spot nodes on demand.
  node_count = var.burst_max_nodes == 0 ? 0 : null

  dynamic "autoscaling" {
    for_each = var.burst_max_nodes > 0 ? [1] : []
    content {
      min_node_count = 0
      max_node_count = var.burst_max_nodes
    }
  }

  management {
    auto_repair  = true
    auto_upgrade = true
  }

  node_config {
    machine_type    = var.burst_machine_type
    spot            = true
    disk_type       = "pd-balanced"
    disk_size_gb    = var.node_disk_size_gb
    service_account = google_service_account.nodes.email
    oauth_scopes    = ["https://www.googleapis.com/auth/cloud-platform"]
    tags            = [var.lb_target_tag]

    labels = {
      "tickeasy.io/pool" = "burst"
    }

    # Only workloads that tolerate this taint (stateless replicas added by HPA) land here.
    taint {
      key    = local.burst_taint.key
      value  = local.burst_taint.value
      effect = local.burst_taint.effect
    }

    workload_metadata_config {
      mode = "GKE_METADATA"
    }

    shielded_instance_config {
      enable_secure_boot = true
    }
  }

  lifecycle {
    # The autoscaler owns node_count once it is enabled.
    ignore_changes = [node_count]
  }
}
