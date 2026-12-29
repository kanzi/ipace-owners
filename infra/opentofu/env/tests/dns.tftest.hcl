mock_provider "google" {}

variables {
  project_id = "ipace-owners-production"
  records = [
    for k in ["ipace-owners.org./A", "ipace-owners.org./MX", "ipace-owners.org./TXT", "_dmarc.ipace-owners.org./TXT", "resend._domainkey.ipace-owners.org./TXT", "send.ipace-owners.org./MX", "send.ipace-owners.org./TXT"] : {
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
    condition     = length(google_dns_record_set.records) == 7 && google_dns_record_set.records["ipace-owners.org./MX"].rrdatas[0] == "10 existing.example." && length(google_dns_record_set.records["ipace-owners.org./TXT"].rrdatas) == 2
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
