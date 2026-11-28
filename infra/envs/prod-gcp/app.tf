# What the Helm chart deploy/helm/tickeasy needs from this stack (phase 3 of
# docs/05-deployment/gcp-production-plan.md): generated app secrets, the identity External
# Secrets uses to read Secret Manager, and the endpoints handed to Helm as a values file.

# --- Secrets generated here (no human ever needs their value) --------------------------------

resource "random_password" "app" {
  for_each = toset(["jwt-secret", "ticketing-qr-secret-key", "waiting-room-webhook-secret"])

  length  = 64
  special = false
}

# AES-256 key of Identity, base64 of 32 random bytes (IDENTITY_AES_KEY).
resource "random_id" "identity_aes_key" {
  byte_length = 32
}

locals {
  app_secrets = merge(
    { for k, p in random_password.app : k => p.result },
    { "identity-aes-key" = random_id.identity_aes_key.b64_std },
  )
}

resource "google_secret_manager_secret" "app" {
  for_each = toset(keys(local.app_secrets))

  secret_id = each.value

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "app" {
  for_each = toset(keys(local.app_secrets))

  secret      = google_secret_manager_secret.app[each.value].id
  secret_data = local.app_secrets[each.value]
}

# --- External Secrets Operator --------------------------------------------------------------
# The operator's Kubernetes service account impersonates this one through Workload Identity and
# may read only the secrets the chart maps, not the VMs' Tailscale keys.

resource "google_service_account" "external_secrets" {
  account_id   = "tickeasy-external-secrets"
  display_name = "External Secrets Operator (GKE)"
}

# --- Credentials of external integrations (entered by the team in secrets.auto.tfvars) -------

locals {
  integration_ids = nonsensitive(toset(keys(var.integration_secrets)))

  # An integration is on only when all of its credentials are present.
  integrations = {
    googleOauth = alltrue([for k in ["google-client-id", "google-client-secret"] : contains(local.integration_ids, k)])
    zalopay     = alltrue([for k in ["zalopay-app-id", "zalopay-key1", "zalopay-key2"] : contains(local.integration_ids, k)])
    mail        = alltrue([for k in ["mail-username", "mail-password"] : contains(local.integration_ids, k)])
    translate   = contains(local.integration_ids, "google-translate-api-key")
  }
}

resource "google_secret_manager_secret" "integration" {
  for_each = local.integration_ids

  secret_id = each.value

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "integration" {
  for_each = local.integration_ids

  secret      = google_secret_manager_secret.integration[each.value].id
  secret_data = var.integration_secrets[each.value]
}

locals {
  external_secrets_ids = concat(
    [for db in ["identity", "booking", "payment", "ticketing", "analytics", "notification"] : "postgres-${db}-password"],
    ["storage-hmac-access-key", "storage-hmac-secret-key", "mongodb-catalog-uri", "origin-tls-crt", "origin-tls-key"],
    keys(local.app_secrets),
    tolist(local.integration_ids),
    # Owned by modules that only exist while the profile runs.
    local.p.running ? ["redis-auth", "data-elastic-password"] : [],
  )
}

resource "google_secret_manager_secret_iam_member" "external_secrets" {
  for_each = toset(local.external_secrets_ids)

  secret_id = each.value
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.external_secrets.email}"

  depends_on = [module.postgres, module.storage, module.redis, module.vm_data, google_secret_manager_secret.app, google_secret_manager_secret.integration]
}

# The workload pool belongs to the cluster, so the binding lives and dies with it.
resource "google_service_account_iam_member" "external_secrets_workload_identity" {
  count = local.running

  service_account_id = google_service_account.external_secrets.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "serviceAccount:${var.project_id}.svc.id.goog[external-secrets/external-secrets]"

  depends_on = [module.cluster]
}

# --- Values for Helm ------------------------------------------------------------------------
# `tofu output -raw helm_values > infra-values.yaml`, then pass it to helm after values-gcp.yaml.

output "helm_values" {
  description = "Infrastructure endpoints as a Helm values file for deploy/helm (null in profile off)."
  value = local.p.running ? yamlencode({
    profile = var.profile
    infra = {
      projectId          = var.project_id
      domain             = var.domain
      integrations       = local.integrations
      lbIp               = module.network.lb_ip
      cloudflareCidrs    = module.network.cloudflare_ipv4_cidrs
      externalSecretsGsa = google_service_account.external_secrets.email
      postgresHost       = module.postgres.host
      redisHost          = module.redis[0].host
      kafkaBootstrap     = "${module.vm_data[0].private_ip}:9094"
      elasticsearchHost  = module.vm_data[0].private_ip
      otlpEndpoint       = "http://${module.vm_signoz[0].private_ip}:4318"
      storage = {
        endpoint             = module.storage.endpoint
        catalogBucket        = module.storage.assets_bucket
        catalogAssetsBaseUrl = module.storage.assets_base_url
        identityBucket       = module.storage.private_buckets["identity-private"]
        analyticsBucket      = module.storage.private_buckets["analytics-private"]
      }
    }
  }) : null
}
