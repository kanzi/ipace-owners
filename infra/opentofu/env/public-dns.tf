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

module "public_dns" {
  source     = "../modules/public-dns"
  count      = var.public_dns_records == null ? 0 : 1
  project_id = local.effective_project_id
  records    = var.public_dns_records
}

output "public_dns_nameservers" {
  description = "Check every server before separately updating the registrar delegation."
  value       = one(module.public_dns[*].nameservers)
}
