# Network of ADR-0004 section 3 on GCP.
# GCP needs no public subnet: the external passthrough load balancer and Cloud NAT are
# regional services, so everything with an IP sits in one private subnet.

locals {
  # Google health checkers of the external passthrough load balancer.
  lb_health_check_cidrs = ["35.191.0.0/16", "209.85.152.0/22", "209.85.204.0/22"]

  internal_cidrs = [
    var.subnet_cidr,
    var.pods_cidr,
    var.services_cidr,
    var.private_services_cidr,
  ]
}

resource "google_compute_network" "this" {
  name                    = var.name
  auto_create_subnetworks = false
  routing_mode            = "REGIONAL"
}

resource "google_compute_subnetwork" "private" {
  name          = "${var.name}-private"
  network       = google_compute_network.this.id
  region        = var.region
  ip_cidr_range = var.subnet_cidr

  # Instances have no public IP; Google APIs (registry, storage, secrets) stay reachable.
  private_ip_google_access = true

  secondary_ip_range {
    range_name    = "pods"
    ip_cidr_range = var.pods_cidr
  }

  secondary_ip_range {
    range_name    = "services"
    ip_cidr_range = var.services_cidr
  }
}

# --- Outbound: Cloud NAT with one static IP ------------------------------------
# This IP is what the Cloudflare WAF trusts.

resource "google_compute_address" "nat" {
  name         = "${var.name}-nat"
  region       = var.region
  address_type = "EXTERNAL"
  network_tier = "PREMIUM"
}

resource "google_compute_router" "this" {
  name    = "${var.name}-router"
  network = google_compute_network.this.id
  region  = var.region
}

resource "google_compute_router_nat" "this" {
  name   = "${var.name}-nat"
  router = google_compute_router.this.name
  region = var.region

  nat_ip_allocate_option             = "MANUAL_ONLY"
  nat_ips                            = [google_compute_address.nat.self_link]
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"

  # Ports grow per VM on demand. The fixed default (64 per VM and destination) dropped the k6
  # VM's connections to the load balancer at a few requests per second (2026-11-29): a load test
  # holds one connection per virtual user. One NAT IP has ~64k ports for every VM together.
  enable_dynamic_port_allocation      = true
  enable_endpoint_independent_mapping = false
  min_ports_per_vm                    = var.nat_min_ports_per_vm
  max_ports_per_vm                    = var.nat_max_ports_per_vm

  log_config {
    enable = true
    filter = "ERRORS_ONLY"
  }
}

# --- Inbound: static IP of the load balancer -------------------------------------------
# Cloudflare DNS points here; Traefik's LoadBalancer Service claims it (phase 3).

resource "google_compute_address" "lb" {
  name         = "${var.name}-lb"
  region       = var.region
  address_type = "EXTERNAL"
  network_tier = "PREMIUM"
}

# --- Private IP for Cloud SQL and Memorystore ------------------------------------

resource "google_compute_global_address" "private_services" {
  name          = "${var.name}-private-services"
  network       = google_compute_network.this.id
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  address       = split("/", var.private_services_cidr)[0]
  prefix_length = tonumber(split("/", var.private_services_cidr)[1])
}

resource "google_service_networking_connection" "private_services" {
  network                 = google_compute_network.this.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.private_services.name]

  # Removing the peering fails while Google still holds producer resources; the VPC
  # deletion that follows drops it anyway.
  deletion_policy = "ABANDON"
}

# --- Firewall ---------------------------------------------------------------------
# The implied rules deny all ingress. GKE adds its own allow rules (priority 1000) for
# LoadBalancer services; the deny rule below sits above them, so only Cloudflare and
# the NAT IP reach the load balancer ports whatever GKE opens.

resource "google_compute_firewall" "allow_internal" {
  name      = "${var.name}-allow-internal"
  network   = google_compute_network.this.name
  priority  = 900
  direction = "INGRESS"

  source_ranges = local.internal_cidrs

  allow {
    protocol = "all"
  }
}

# SSH through IAP TCP forwarding to the VMs tagged iap-ssh (VMs without Tailscale).
resource "google_compute_firewall" "allow_iap_ssh" {
  name      = "${var.name}-allow-iap-ssh"
  network   = google_compute_network.this.name
  priority  = 900
  direction = "INGRESS"

  source_ranges = ["35.235.240.0/20"]
  target_tags   = ["iap-ssh"]

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

resource "google_compute_firewall" "allow_lb_edge" {
  name        = "${var.name}-allow-lb-edge"
  network     = google_compute_network.this.name
  priority    = 900
  direction   = "INGRESS"
  description = "Load balancer traffic from Cloudflare and from the NAT IP (k6, SigNoz webhook)."

  source_ranges = concat(var.cloudflare_ipv4_cidrs, ["${google_compute_address.nat.address}/32"])
  target_tags   = [var.lb_target_tag]

  allow {
    protocol = "tcp"
    ports    = var.lb_ports
  }
}

resource "google_compute_firewall" "allow_lb_health_check" {
  name      = "${var.name}-allow-lb-health-check"
  network   = google_compute_network.this.name
  priority  = 900
  direction = "INGRESS"

  source_ranges = local.lb_health_check_cidrs
  target_tags   = [var.lb_target_tag]

  allow {
    protocol = "tcp"
  }
}

resource "google_compute_firewall" "deny_lb_other" {
  name      = "${var.name}-deny-lb-other"
  network   = google_compute_network.this.name
  priority  = 950
  direction = "INGRESS"

  source_ranges = ["0.0.0.0/0"]
  target_tags   = [var.lb_target_tag]

  deny {
    protocol = "tcp"
    ports    = var.lb_ports
  }
}
