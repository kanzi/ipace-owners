mock_provider "google" {}

variables {
  project_id = "ipace-owners-production"
  records = [
    for k in ["ipace-owners.org./A", "ipace-owners.org./MX", "ipace-owners.org./TXT", "_dmarc.ipace-owners.org./TXT", "resend._domainkey.ipace-owners.org./TXT", "send.ipace-owners.org./MX", "send.ipace-owners.org./TXT", "resend._domainkey.stage.ipace-owners.org./TXT", "send.stage.ipace-owners.org./MX", "send.stage.ipace-owners.org./TXT"] : {
      name    = split("/", k)[0]
      type    = split("/", k)[1]
      ttl     = 300
      rrdatas = endswith(k, "/MX") ? ["10 existing.example."] : endswith(k, "/A") ? ["192.0.2.1"] : ["verification", "second"]
    }
  ]
}

run "parallel_zone" {
  command = plan
  module { source = "../modules/public-dns" }
  assert {
    condition     = length(google_dns_record_set.records) == 10 && google_dns_record_set.records["ipace-owners.org./MX"].rrdatas[0] == "10 existing.example." && length(google_dns_record_set.records["ipace-owners.org./TXT"].rrdatas) == 2
    error_message = "Preserve inbound mail and all verification values."
  }
}
run "no_empty_zone" {
  command = plan
  module { source = "../modules/public-dns" }
  variables { records = [] }
  expect_failures = [google_dns_managed_zone.owners]
}
run "no_staging_zone" {
  command = plan
  module { source = "../modules/public-dns" }
  variables { project_id = "ipace-owners-staging" }
  expect_failures = [var.project_id]
}

run "staging_forge_only" {
  command = plan
  module { source = "../modules/public-dns" }
  variables { forge_labels = { staging = "mail" } }
  assert {
    condition     = length(google_dns_record_set.records) == 11 && google_dns_record_set.records["mail.stage.ipace-owners.org./CNAME"].rrdatas[0] == "send.forge.rmta.net." && !contains(keys(google_dns_record_set.records), "mail.ipace-owners.org./CNAME")
    error_message = "Staging must add only the staging alias."
  }
}

run "both_forge_domains" {
  command = plan
  module { source = "../modules/public-dns" }
  variables { forge_labels = { staging = "mail", production = "forge" } }
  assert {
    condition     = length(google_dns_record_set.records) == 12 && google_dns_record_set.records["forge.ipace-owners.org./CNAME"].rrdatas[0] == "send.forge.rmta.net." && alltrue([for r in var.records : toset(google_dns_record_set.records["${r.name}/${r.type}"].rrdatas) == toset(r.rrdatas)])
    error_message = "Use distinct labels and retain all original records."
  }
}

run "reject_existing_mail_host" {
  command = plan
  module { source = "../modules/public-dns" }
  variables { forge_labels = { production = "send" } }
  expect_failures = [google_dns_managed_zone.owners]
}

run "reject_fqdn" {
  command = plan
  module { source = "../modules/public-dns" }
  variables { forge_labels = { staging = "mail.stage" } }
  expect_failures = [var.forge_labels]
}
