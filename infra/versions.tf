terraform {
  required_version = "= 1.17.2"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "= 6.74.0"
    }
  }

  # Remote state lives in a versioned, encrypted S3 bucket in eu-north-1 with
  # native S3 lockfiles (DynamoDB locking is deprecated). Supply the bucket
  # name via gitignored infra/backend.hcl (see backend.hcl.example) so the AWS
  # account ID is not hardcoded in the repository.
  backend "s3" {
    key          = "prod/terraform.tfstate"
    region       = "eu-north-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.aws_region
}
