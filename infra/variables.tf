variable "aws_region" {
  description = "Selected AWS Region for Sonophile's production project."
  type        = string
  default     = "eu-north-1"

  validation {
    condition     = var.aws_region == "eu-north-1"
    error_message = "Sonophile's AWS project is restricted to eu-north-1."
  }
}
