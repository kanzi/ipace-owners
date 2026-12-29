terraform {
  required_providers {
    google = {
      source = "hashicorp/google"
    }
  }
}

variable "project_id" {
  type = string
  validation {
    condition     = var.project_id == "ipace-owners-production"
    error_message = "Only the production project may host this public zone."
  }
}

variable "records" {
  description = "Reviewed public record sets from the current provider, using absolute names and Google RDATA syntax."
  type = list(object({
    name    = string
    type    = string
    ttl     = number
    rrdatas = set(string)
  }))
  validation {
    condition = alltrue([for r in var.records :
      (r.name == "ipace-owners.org." || endswith(r.name, ".ipace-owners.org.")) &&
      lower(r.name) == r.name && upper(r.type) == r.type &&
      r.ttl > 0 && floor(r.ttl) == r.ttl && length(r.rrdatas) > 0 &&
      alltrue([for value in r.rrdatas : trimspace(value) != ""]) &&
      r.type != "SOA" && !(r.name == "ipace-owners.org." && contains(["NS", "CNAME"], r.type))
    ])
    error_message = "Use lowercase absolute in-zone names, uppercase types, positive TTLs and nonempty values. Google owns apex NS and SOA."
  }
}

locals {
  records = { for r in var.records : "${r.name}/${r.type}" => r }
}

resource "google_project_service" "dns" {
  project            = var.project_id
  service            = "dns.googleapis.com"
  disable_on_destroy = false
}

resource "google_dns_managed_zone" "owners" {
  project       = google_project_service.dns.project
  name          = "ipace-owners-org"
  dns_name      = "ipace-owners.org."
  visibility    = "public"
  description   = "I-PACE Owners public DNS"
  force_destroy = false

  lifecycle {
    prevent_destroy = true
    precondition {
      condition = alltrue([for key in [
        "ipace-owners.org./A", "ipace-owners.org./MX", "ipace-owners.org./TXT",
        "_dmarc.ipace-owners.org./TXT", "resend._domainkey.ipace-owners.org./TXT",
        "send.ipace-owners.org./MX", "send.ipace-owners.org./TXT"
      ] : contains(keys(local.records), key)])
      error_message = "Missing required website, verification, mail or Resend records. Check the complete source zone."
    }
  }
}

resource "google_dns_record_set" "records" {
  for_each     = local.records
  project      = var.project_id
  managed_zone = google_dns_managed_zone.owners.name
  name         = each.value.name
  type         = each.value.type
  ttl          = each.value.ttl
  rrdatas      = sort(tolist(each.value.rrdatas))
}

output "nameservers" {
  value = google_dns_managed_zone.owners.name_servers
}
