variable "aws_region" {
  description = "Selected AWS Region for Sonophile's production project."
  type        = string
  default     = "eu-north-1"

  validation {
    condition     = var.aws_region == "eu-north-1"
    error_message = "Sonophile's AWS project is restricted to eu-north-1."
  }
}

variable "alert_email" {
  description = "Email address receiving AWS budget alerts (and CloudWatch alarms in PR 5). Set in gitignored infra/terraform.tfvars."
  type        = string

  validation {
    condition     = can(regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", var.alert_email))
    error_message = "alert_email must be a valid email address."
  }
}

variable "codeconnections_connection_id" {
  description = "UUID suffix of the AWS CodeConnections GitHub connection (sonophile-github)."
  type        = string
  default     = "ebf457ef-28c8-4a82-8c6e-9a6f3be99b42"
}

variable "github_repository_url" {
  description = "HTTPS clone URL of the GitHub repository built by CodeBuild."
  type        = string
  default     = "https://github.com/lukedev45/Sonophile.git"
}
