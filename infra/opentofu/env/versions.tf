terraform {
  required_version = ">= 1.13.0, < 2.0.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 8.0"
    }
    github = {
      source  = "integrations/github"
      version = "~> 6.0"
    }
    resend = {
      source  = "y0n0zawa/resend"
      version = "~> 1.0"
    }
  }
}
