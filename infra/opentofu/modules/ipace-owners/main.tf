locals {
  project_name                      = var.project_name != "" ? var.project_name : "ipace-owners-${var.environment}"
  firebase_project_display_name     = var.firebase_project_display_name != "" ? var.firebase_project_display_name : (var.environment == "production" ? "I-PACE Owners" : "I-PACE Owners ${var.environment}")
  firebase_app_name                 = var.firebase_web_app_display_name != "" ? var.firebase_web_app_display_name : "ipace-owners-${var.environment}"
  snapshot_bucket_name              = "${var.project_id}-member-snapshots"
  campaign_media_bucket_name        = "${var.project_id}-campaign-media"
  member_story_media_bucket_name    = "${var.project_id}-member-story-media"
  deployer_account_id               = "github-deployer"
  firebase_hosting_site_id          = var.firebase_hosting_site_id != "" ? var.firebase_hosting_site_id : var.project_id
  email_continue_host               = regex("^https?://([^/]+)", var.site_url)[0]
  firebase_auth_email_action_domain = var.firebase_auth_email_action_domain != "" ? var.firebase_auth_email_action_domain : local.email_continue_host
  firebase_auth_email_script        = abspath("${path.module}/../../../../scripts/configure-firebase-auth-email.mjs")
  firebase_admins_script            = abspath("${path.module}/../../../../scripts/reconcile-firebase-admins.mjs")
  firebase_admin_users = merge(var.firebase_admin_users, {
    dan = "dan@kanzi.co.uk"
  })
  production_data_protection = var.environment == "production"
  firestore_backup_retention = "8467200s" # 14 weeks, the Firestore scheduled-backup maximum.
  firebase_auth_authorized_domains = distinct(compact(concat([
    local.email_continue_host,
    "${var.project_id}.firebaseapp.com",
    "${var.project_id}.web.app",
    "localhost",
  ], var.firebase_auth_authorized_domains)))
  project_parent = var.gcp_folder_id != "" ? {
    type = "folder"
    id   = var.gcp_folder_id
    } : var.gcp_org_id != "" ? {
    type = "organization"
    id   = var.gcp_org_id
  } : null
}

resource "google_project" "default" {
  count = var.create_gcp_project ? 1 : 0

  project_id      = var.project_id
  name            = local.project_name
  org_id          = local.project_parent != null && local.project_parent.type == "organization" ? local.project_parent.id : null
  folder_id       = local.project_parent != null && local.project_parent.type == "folder" ? local.project_parent.id : null
  billing_account = var.billing_account != "" ? var.billing_account : null
}

resource "google_project_service" "required" {
  for_each = toset([
    "artifactregistry.googleapis.com",
    "cloudbuild.googleapis.com",
    "cloudtrace.googleapis.com",
    "telemetry.googleapis.com",
    "cloudfunctions.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "firebase.googleapis.com",
    "firebasehosting.googleapis.com",
    "firestore.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "identitytoolkit.googleapis.com",
    "monitoring.googleapis.com",
    "aiplatform.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "serviceusage.googleapis.com",
    "storage.googleapis.com",
  ])

  project            = var.project_id
  service            = each.key
  disable_on_destroy = false

  depends_on = [google_project.default]
}

resource "google_project_service_identity" "vertex_ai" {
  provider = google-beta

  project = var.project_id
  service = "aiplatform.googleapis.com"

  depends_on = [google_project_service.required]
}

resource "google_firebase_project" "default" {
  provider = google-beta
  project  = var.project_id

  depends_on = [google_project_service.required]
}

resource "google_firebase_hosting_custom_domain" "default" {
  provider = google-beta
  for_each = var.firebase_hosting_custom_domains

  project               = var.project_id
  site_id               = local.firebase_hosting_site_id
  custom_domain         = each.key
  redirect_target       = each.value.redirect_target != "" ? each.value.redirect_target : null
  wait_dns_verification = false
  deletion_policy       = "PREVENT"

  depends_on = [google_firebase_project.default]
}

resource "google_firebase_web_app" "default" {
  provider = google-beta

  project      = var.project_id
  display_name = local.firebase_app_name

  depends_on = [google_firebase_project.default]
}

resource "google_identity_platform_config" "default" {
  provider           = google-beta
  project            = var.project_id
  authorized_domains = local.firebase_auth_authorized_domains

  # Hosting preview deployments add a short-lived Firebase Auth continuation
  # hostname. Do not remove it during an otherwise unrelated infrastructure apply.
  lifecycle {
    ignore_changes = [authorized_domains]
  }

  sign_in {
    allow_duplicate_emails = false

    email {
      enabled           = true
      password_required = false
    }

    phone_number {
      enabled            = false
      test_phone_numbers = {}
    }
  }

  depends_on = [google_project_service.required]
}

resource "terraform_data" "firebase_auth_email" {
  count = var.manage_firebase_auth_email_templates ? 1 : 0

  triggers_replace = [
    var.project_id,
    var.firebase_auth_email_domain,
    local.firebase_project_display_name,
    filesha256(local.firebase_auth_email_script),
  ]

  provisioner "local-exec" {
    command = "node ${local.firebase_auth_email_script}"

    environment = {
      GCP_PROJECT_ID                = var.project_id
      FIREBASE_AUTH_EMAIL_DOMAIN    = var.firebase_auth_email_domain
      FIREBASE_PROJECT_DISPLAY_NAME = local.firebase_project_display_name
    }
  }

  depends_on = [google_identity_platform_config.default]
}

resource "terraform_data" "firebase_admins" {
  count = var.manage_firebase_admins ? 1 : 0

  triggers_replace = [
    var.project_id,
    jsonencode(local.firebase_admin_users),
    filesha256(local.firebase_admins_script),
  ]

  provisioner "local-exec" {
    command = "node ${local.firebase_admins_script}"

    environment = {
      GCP_PROJECT_ID            = var.project_id
      FIREBASE_ADMIN_USERS_JSON = jsonencode(local.firebase_admin_users)
    }
  }

  depends_on = [google_identity_platform_config.default]
}

resource "resend_domain" "auth_email" {
  count = var.manage_resend_domain && var.resend_domain != "" ? 1 : 0

  name           = var.resend_domain
  region         = var.resend_region
  open_tracking  = false
  click_tracking = false
  tls            = "enforced"
}

data "google_firebase_web_app_config" "default" {
  provider = google-beta

  project    = var.project_id
  web_app_id = google_firebase_web_app.default.app_id
}

resource "google_firestore_database" "default" {
  project                           = var.project_id
  name                              = var.project_id
  location_id                       = var.region
  type                              = "FIRESTORE_NATIVE"
  point_in_time_recovery_enablement = local.production_data_protection ? "POINT_IN_TIME_RECOVERY_ENABLED" : null
  delete_protection_state           = local.production_data_protection ? "DELETE_PROTECTION_ENABLED" : null
  deletion_policy                   = local.production_data_protection ? "PREVENT" : "ABANDON"

  depends_on = [google_project_service.required]
}

resource "google_firestore_backup_schedule" "default" {
  count = local.production_data_protection ? 1 : 0

  project         = var.project_id
  database        = google_firestore_database.default.name
  retention       = local.firestore_backup_retention
  deletion_policy = "PREVENT"

  daily_recurrence {}
}

resource "google_storage_bucket" "snapshots" {
  name                        = local.snapshot_bucket_name
  location                    = upper(var.region)
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  depends_on = [google_project_service.required]
}

resource "google_storage_bucket" "campaign_media" {
  name                        = local.campaign_media_bucket_name
  location                    = upper(var.region)
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age            = var.campaign_media_work_retention_days
      matches_prefix = ["work/"]
    }

    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.required]
}

resource "google_storage_bucket" "member_story_media" {
  name                        = local.member_story_media_bucket_name
  location                    = upper(var.region)
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  cors {
    origin          = distinct(compact([for origin in concat([var.site_url], split(",", var.allowed_origins)) : trimspace(origin)]))
    method          = ["GET", "HEAD", "PUT"]
    response_header = ["Content-Type", "ETag"]
    max_age_seconds = 3600
  }

  lifecycle_rule {
    condition {
      age            = 2
      matches_prefix = ["pending/"]
    }

    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.required]
}

resource "google_secret_manager_secret" "firebase_web_api_key" {
  secret_id = "firebase-web-api-key"

  replication {
    auto {}
  }

  depends_on = [google_project_service.required]
}

resource "google_secret_manager_secret_version" "firebase_web_api_key" {
  secret      = google_secret_manager_secret.firebase_web_api_key.id
  secret_data = data.google_firebase_web_app_config.default.api_key
}

resource "google_secret_manager_secret" "vin_pepper" {
  secret_id           = "vin-pepper"
  deletion_policy     = "ABANDON"
  deletion_protection = true

  replication {
    auto {}
  }

  depends_on = [google_project_service.required]
}

resource "google_secret_manager_secret" "resend_api_key" {
  secret_id           = "resend-api-key"
  deletion_policy     = "ABANDON"
  deletion_protection = true

  replication {
    auto {}
  }

  depends_on = [google_project_service.required]
}

resource "google_secret_manager_secret" "resend_webhook_secret" {
  secret_id           = "resend-webhook-secret"
  deletion_policy     = "ABANDON"
  deletion_protection = true

  replication {
    auto {}
  }

  depends_on = [google_project_service.required]
}

resource "google_secret_manager_secret" "ideal_postcodes_api_key" {
  secret_id           = "ideal-postcodes-api-key"
  deletion_policy     = "ABANDON"
  deletion_protection = true

  replication {
    auto {}
  }

  depends_on = [google_project_service.required]
}

resource "google_secret_manager_secret" "instagram_access_token" {
  secret_id           = "instagram-access-token"
  deletion_policy     = "ABANDON"
  deletion_protection = true

  replication {
    auto {}
  }

  depends_on = [google_project_service.required]
}

resource "terraform_data" "local_secret_versions" {
  # Runs locally on every apply. The Go helper skips unset values and does not
  # expose values or fingerprints to OpenTofu state.
  triggers_replace = [timestamp()]

  provisioner "local-exec" {
    command = "${path.root}/../../../functions/firebase-go/secret-version-bootstrap"
    environment = {
      GCP_PROJECT_ID = var.project_id
    }
  }

  depends_on = [
    google_secret_manager_secret.vin_pepper,
    google_secret_manager_secret.resend_api_key,
    google_secret_manager_secret.resend_webhook_secret,
    google_secret_manager_secret.ideal_postcodes_api_key,
    google_secret_manager_secret.instagram_access_token,
  ]
}

resource "google_service_account" "runtime" {
  account_id   = "ipace-functions"
  display_name = "I-PACE Owners Cloud Functions runtime"

  depends_on = [google_project_service.required]
}

resource "google_project_iam_member" "runtime_traces" {
  for_each = toset([
    "roles/telemetry.tracesWriter",
    "roles/serviceusage.serviceUsageConsumer",
  ])
  project = var.project_id
  role    = each.key
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "runtime_firestore" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "runtime_auth" {
  project = var.project_id
  role    = "roles/firebaseauth.admin"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "runtime_vertex_ai" {
  project = var.project_id
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "vertex_ai_service_agent" {
  project = var.project_id
  role    = "roles/aiplatform.serviceAgent"
  member  = "serviceAccount:${google_project_service_identity.vertex_ai.email}"
}

resource "google_storage_bucket_iam_member" "runtime_snapshots" {
  bucket = google_storage_bucket.snapshots.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_storage_bucket_iam_member" "runtime_campaign_media" {
  bucket = google_storage_bucket.campaign_media.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_storage_bucket_iam_member" "runtime_member_story_media" {
  bucket = google_storage_bucket.member_story_media.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.runtime.email}"
}

# Cloud Run uses short-lived service-account credentials. Signed upload and
# review URLs therefore use IAM signBlob rather than a stored private key.
resource "google_service_account_iam_member" "runtime_signed_urls" {
  service_account_id = google_service_account.runtime.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_storage_bucket_iam_member" "vertex_ai_campaign_media" {
  bucket = google_storage_bucket.campaign_media.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_project_service_identity.vertex_ai.email}"
}

resource "google_secret_manager_secret_iam_member" "runtime_api_key" {
  secret_id = google_secret_manager_secret.firebase_web_api_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_secret_manager_secret_iam_member" "runtime_vin_pepper" {
  secret_id = google_secret_manager_secret.vin_pepper.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_secret_manager_secret_iam_member" "runtime_resend_api_key" {
  secret_id = google_secret_manager_secret.resend_api_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_secret_manager_secret_iam_member" "runtime_resend_webhook_secret" {
  secret_id = google_secret_manager_secret.resend_webhook_secret.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_secret_manager_secret_iam_member" "runtime_ideal_postcodes_api_key" {
  secret_id = google_secret_manager_secret.ideal_postcodes_api_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_secret_manager_secret_iam_member" "runtime_instagram_access_token" {
  secret_id = google_secret_manager_secret.instagram_access_token.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}

check "instagram_publishing_configuration" {
  assert {
    condition = !var.instagram_publishing_enabled || (
      can(regex("^[0-9]+$", var.instagram_user_id)) &&
      can(regex("^v[0-9]+\\.[0-9]+$", var.instagram_graph_api_version))
    )
    error_message = "instagram_user_id and instagram_graph_api_version must be valid when Instagram publishing is enabled."
  }
}

resource "google_service_account" "github_deployer" {
  account_id   = local.deployer_account_id
  display_name = "GitHub Actions deployer for ${var.environment}"

  depends_on = [google_project_service.required]
}

resource "google_project_iam_custom_role" "github_firebase_auth_config" {
  project     = var.project_id
  role_id     = "ipaceFirebaseAuthConfig"
  title       = "I-PACE Firebase Auth config updater"
  description = "Allows CI to maintain Firebase Auth domains for Hosting previews."
  permissions = [
    "firebaseauth.configs.get",
    "firebaseauth.configs.update",
  ]
}

resource "google_project_iam_member" "github_firebase_auth_config" {
  project = var.project_id
  role    = google_project_iam_custom_role.github_firebase_auth_config.name
  member  = "serviceAccount:${google_service_account.github_deployer.email}"
}

resource "google_project_iam_member" "github_deployer_roles" {
  for_each = toset([
    "roles/artifactregistry.writer",
    "roles/cloudbuild.builds.editor",
    "roles/cloudfunctions.developer",
    "roles/firebasehosting.admin",
    "roles/iam.serviceAccountUser",
    "roles/run.admin",
    "roles/serviceusage.serviceUsageConsumer",
    "roles/storage.admin",
  ])

  project = var.project_id
  role    = each.key
  member  = "serviceAccount:${google_service_account.github_deployer.email}"
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github-${var.environment}"
  display_name              = "GitHub Actions ${var.environment}"

  depends_on = [google_project_service.required]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  display_name                       = "GitHub"
  attribute_condition                = "assertion.repository == '${var.github_owner}/${var.github_repo}'"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.actor"      = "assertion.actor"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "github_wif" {
  service_account_id = google_service_account.github_deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_owner}/${var.github_repo}"
}

resource "google_firestore_field" "mail_event_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "mailDeliveryEvents"
  field      = "expires"
  ttl_config {}
}
