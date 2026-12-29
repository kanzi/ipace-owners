variable "project_id" {
  description = "GCP project ID for this environment. If create_gcp_project is true, this project will be created."
  type        = string
}

variable "create_gcp_project" {
  description = "Whether OpenTofu should create the GCP project before enabling Firebase."
  type        = bool
  default     = false
}

variable "project_name" {
  description = "Display name for the GCP project when create_gcp_project is true."
  type        = string
  default     = ""
}

variable "firebase_project_display_name" {
  description = "Public-facing Firebase project name shown in default Firebase Auth emails."
  type        = string
  default     = ""
}

variable "gcp_org_id" {
  description = "GCP organisation ID for project creation. Leave empty when using folder_id or an existing project."
  type        = string
  default     = ""
}

variable "gcp_folder_id" {
  description = "GCP folder ID for project creation. Leave empty when using org_id or an existing project."
  type        = string
  default     = ""
}

variable "billing_account" {
  description = "Billing account ID to attach when create_gcp_project is true."
  type        = string
  default     = ""
}

variable "region" {
  description = "Primary region for Functions and storage."
  type        = string
  default     = "europe-west2"
}

variable "veo_location" {
  description = "Vertex AI location used for Veo generation requests. Veo 3.1 generation is processed in us-central1."
  type        = string
  default     = "us-central1"

  validation {
    condition     = var.veo_location == "us-central1"
    error_message = "veo_location must be us-central1 for the configured Veo 3.1 model; the global routing alias is not allowed."
  }
}

variable "veo_model_id" {
  description = "Production Vertex AI Veo model ID used by asynchronous campaign-video generation."
  type        = string
  default     = "veo-3.1-generate-001"
}

variable "campaign_media_work_retention_days" {
  description = "Days to retain private Veo working objects under work/. Approved masters are retained and versioned."
  type        = number
  default     = 30

  validation {
    condition     = var.campaign_media_work_retention_days >= 1
    error_message = "campaign_media_work_retention_days must be at least 1."
  }
}

variable "instagram_publishing_enabled" {
  description = "Whether deployment should mount the separately provisioned Instagram OAuth access-token secret."
  type        = bool
  default     = false
}

variable "instagram_user_id" {
  description = "Instagram Professional account user ID. Required when publishing is enabled."
  type        = string
  default     = ""
}

variable "instagram_graph_api_version" {
  description = "Explicit supported Instagram Graph API version, for example vNN.0. Required when publishing is enabled."
  type        = string
  default     = ""
}

variable "environment" {
  description = "Environment name, for example staging or production."
  type        = string
}

variable "github_owner" {
  description = "GitHub organisation or user that owns the repository."
  type        = string
}

variable "github_repo" {
  description = "GitHub repository name."
  type        = string
  default     = "ipace-owners"
}

variable "allowed_origins" {
  description = "Comma-separated browser origins allowed to call APIs."
  type        = string
  default     = ""
}

variable "member_feature_access" {
  description = "Owners stories access: public (anonymous viewing), all (signed-in members), off, or comma-separated Firebase roles. Authoring always requires sign-in."
  type        = map(string)
  default     = {}
}

variable "site_url" {
  description = "Canonical URL for this environment, used as the Firebase email-link continue URL."
  type        = string
}

variable "firebase_auth_authorized_domains" {
  description = "Additional Firebase Auth authorized domains for email-link continue URLs."
  type        = list(string)
  default     = []
}

variable "manage_firebase_admins" {
  description = "Whether OpenTofu reconciles the authoritative Firebase administrator set. The required project owner is always included."
  type        = bool
  default     = true
}

variable "firebase_admin_users" {
  description = "Additional administrator labels mapped to Firebase Auth email addresses. The reconciler resolves environment-specific UIDs."
  type        = map(string)
  default     = {}
}

variable "manage_firebase_auth_email_templates" {
  description = "Whether OpenTofu manages supported Firebase Auth email settings and sender-domain verification."
  type        = bool
  default     = true
}

variable "firebase_auth_email_domain" {
  description = "Verified custom sender domain for Firebase Auth emails. Leave empty to retain Firebase's default sender domain."
  type        = string
  default     = ""
}

variable "firebase_auth_email_action_domain" {
  description = "Firebase Hosting domain used for email action links. Defaults to the host from site_url."
  type        = string
  default     = ""
}

variable "firebase_web_app_display_name" {
  description = "Display name for the Firebase Web App created for this environment."
  type        = string
  default     = ""
}

variable "firebase_hosting_site_id" {
  description = "Firebase Hosting site ID. Defaults to the GCP project ID for the default Hosting site."
  type        = string
  default     = ""
}

variable "firebase_hosting_custom_domains" {
  description = "Custom Firebase Hosting domains keyed by domain name, with an optional redirect target."
  type = map(object({
    redirect_target = optional(string, "")
  }))
  default = {}
}

variable "resend_from" {
  description = "Optional Resend sender address for custom passwordless Auth emails, for example 'I-PACE Owners <members@ipace-owners.org>'."
  type        = string
  default     = ""
}

variable "resend_reply_to" {
  description = "Optional Reply-To address for Resend passwordless Auth emails."
  type        = string
  default     = ""
}

variable "resend_asset_base_url" {
  description = "Optional absolute base URL for email image assets. Defaults in code to the custom continueUrl origin or production site."
  type        = string
  default     = ""
}

variable "manage_resend_domain" {
  description = "Whether OpenTofu should create/read the Resend sending domain and output its DNS verification records."
  type        = bool
  default     = false
}

variable "resend_domain" {
  description = "Resend sending domain to manage. DNS records are output for the authoritative DNS provider."
  type        = string
  default     = ""
}

variable "resend_region" {
  description = "Resend region for the sending domain."
  type        = string
  default     = "eu-west-1"
}

variable "monitoring_enabled" {
  description = "Whether to manage external uptime checks, an operations dashboard, and alerts for this environment."
  type        = bool
  default     = false
}

variable "monitoring_alert_email" {
  description = "Optional email recipient for Monitoring alerts. Leave empty to create alerts without email notifications."
  type        = string
  default     = ""
}

variable "manage_github_actions" {
  description = "Whether this module should create/update GitHub Actions environments, variables and secrets."
  type        = bool
  default     = true
}

variable "resend_webhook_enabled" {
  description = "Bind the signing secret after its version has been provisioned."
  type        = bool
  default     = false
  nullable    = false
}

variable "support_inbox_ready" {
  description = "Publish the tested support mailbox in production."
  type        = bool
  default     = false
  nullable    = false
}

variable "privacy_inbox_ready" {
  description = "Publish the tested data protection mailbox in production."
  type        = bool
  default     = false
  nullable    = false
}
