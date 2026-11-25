# Production on GCP: ADR-0004, steps of docs/05-deployment/gcp-production-plan.md phase 2.

module "network" {
  source = "../../modules/gcp/network"

  region = var.region
}
