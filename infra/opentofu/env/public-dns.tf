variable "public_dns_records" {
  description = "Set only in production after the complete zone has been reconciled. Null leaves DNS management off."
  type = list(object({
    name    = string
    type    = string
    ttl     = number
    rrdatas = set(string)
  }))
  default = null
  validation {
    condition     = var.public_dns_records == null || var.environment == "production"
    error_message = "Public DNS belongs in production only."
  }
}

variable "resend_forge_labels" {
  description = "Verified Resend return-path labels by environment. Configure both in the production zone only."
  type        = map(string)
  default     = {}
  nullable    = false
  validation {
    condition     = length(var.resend_forge_labels) == 0 || (var.environment == "production" && var.public_dns_records != null)
    error_message = "Forge requires the production Cloud DNS inventory."
  }
}

module "public_dns" {
  forge_labels = var.resend_forge_labels
  source       = "../modules/public-dns"
  count        = var.public_dns_records == null ? 0 : 1
  project_id   = local.effective_project_id
  records      = var.public_dns_records
}

output "public_dns_nameservers" {
  description = "Check every server before separately updating the registrar delegation."
  value       = one(module.public_dns[*].nameservers)
}
