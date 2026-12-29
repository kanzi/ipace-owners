locals {
  github_actions_suffix = upper(var.environment)

  github_actions_variables = merge({
    "ALLOWED_ORIGINS_${local.github_actions_suffix}"             = var.allowed_origins
    "CAMPAIGN_MEDIA_BUCKET_${local.github_actions_suffix}"       = google_storage_bucket.campaign_media.name
    "MEMBER_STORY_MEDIA_BUCKET_${local.github_actions_suffix}"   = google_storage_bucket.member_story_media.name
    "MEMBER_FEATURE_ACCESS_${local.github_actions_suffix}"       = jsonencode(var.member_feature_access)
    "FIREBASE_APP_ID_${local.github_actions_suffix}"             = google_firebase_web_app.default.app_id
    "FIREBASE_AUTH_DOMAIN_${local.github_actions_suffix}"        = data.google_firebase_web_app_config.default.auth_domain
    "FIREBASE_EMAIL_CONTINUE_URL_${local.github_actions_suffix}" = var.site_url
    "FIREBASE_EMAIL_LINK_DOMAIN_${local.github_actions_suffix}"  = local.firebase_auth_email_action_domain
    "FIREBASE_STORAGE_BUCKET_${local.github_actions_suffix}"     = data.google_firebase_web_app_config.default.storage_bucket
    "FIREBASE_${local.github_actions_suffix}_PROJECT_ID"         = var.project_id
    "FIRESTORE_DATABASE_ID_${local.github_actions_suffix}"       = google_firestore_database.default.name
    "GCP_REGION"                                                 = var.region
    "RESEND_ASSET_BASE_URL_${local.github_actions_suffix}"       = var.resend_asset_base_url
    "RESEND_WEBHOOK_ENABLED_${local.github_actions_suffix}"      = tostring(var.resend_webhook_enabled)
    "RESEND_FROM_${local.github_actions_suffix}"                 = var.resend_from
    "RESEND_REPLY_TO_${local.github_actions_suffix}"             = var.resend_reply_to
    "SNAPSHOT_BUCKET_${local.github_actions_suffix}"             = google_storage_bucket.snapshots.name
    "VEO_LOCATION_${local.github_actions_suffix}"                = var.veo_location
    "VEO_MODEL_ID_${local.github_actions_suffix}"                = var.veo_model_id
    }, var.environment == "production" ? {
    "SUPPORT_INBOX_READY_PRODUCTION" = tostring(var.support_inbox_ready)
    "PRIVACY_INBOX_READY_PRODUCTION" = tostring(var.privacy_inbox_ready)
    } : {}, var.instagram_publishing_enabled ? {
    "INSTAGRAM_GRAPH_API_VERSION_${local.github_actions_suffix}" = var.instagram_graph_api_version
    "INSTAGRAM_USER_ID_${local.github_actions_suffix}"           = var.instagram_user_id
  } : {})

  github_actions_secrets = merge({
    "FIREBASE_WEB_API_KEY_${local.github_actions_suffix}"           = data.google_firebase_web_app_config.default.api_key
    "GCP_DEPLOYER_SERVICE_ACCOUNT_${local.github_actions_suffix}"   = google_service_account.github_deployer.email
    "GCP_FUNCTIONS_SERVICE_ACCOUNT_${local.github_actions_suffix}"  = google_service_account.runtime.email
    "GCP_WORKLOAD_IDENTITY_PROVIDER_${local.github_actions_suffix}" = google_iam_workload_identity_pool_provider.github.name
  })

  github_actions_secret_names = toset([
    "FIREBASE_WEB_API_KEY_${local.github_actions_suffix}",
    "GCP_DEPLOYER_SERVICE_ACCOUNT_${local.github_actions_suffix}",
    "GCP_FUNCTIONS_SERVICE_ACCOUNT_${local.github_actions_suffix}",
    "GCP_WORKLOAD_IDENTITY_PROVIDER_${local.github_actions_suffix}",
  ])
}

resource "github_repository_environment" "actions" {
  count = var.manage_github_actions ? 1 : 0

  repository  = var.github_repo
  environment = var.environment
}

resource "github_actions_environment_variable" "actions" {
  for_each = var.manage_github_actions ? local.github_actions_variables : {}

  repository    = var.github_repo
  environment   = var.environment
  variable_name = each.key
  value         = each.value

  depends_on = [github_repository_environment.actions]
}

resource "github_actions_environment_secret" "actions" {
  for_each = var.manage_github_actions ? local.github_actions_secret_names : []

  repository  = var.github_repo
  environment = var.environment
  secret_name = each.key
  value       = local.github_actions_secrets[each.key]

  depends_on = [github_repository_environment.actions]
}
