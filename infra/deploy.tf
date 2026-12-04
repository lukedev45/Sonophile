# ---- ECR repository, lifecycle policy and registry scan config ----

resource "aws_ecr_repository" "app" {
  name                 = "sonophile"
  image_tag_mutability = "IMMUTABLE"

  encryption_configuration {
    encryption_type = "AES256"
  }

  # Basic vulnerability scanning is configured at the registry level below
  # because the per-repository setting is deprecated (decision 0008).
  image_scanning_configuration {
    scan_on_push = false
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep the 10 most recent images and delete older ones. Bounds storage cost while leaving enough history to roll back."
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = 10
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

resource "aws_ecr_registry_scanning_configuration" "registry" {
  scan_type = "BASIC"

  rule {
    scan_frequency = "SCAN_ON_PUSH"

    repository_filter {
      filter      = "sonophile"
      filter_type = "WILDCARD"
    }
  }
}

# ---- Locked-down Systems Manager deploy document ----

resource "aws_ssm_document" "deploy" {
  name            = "Sonophile-Deploy"
  document_type   = "Command"
  document_format = "JSON"
  content         = file("${path.module}/../deploy/ssm-deploy-document.json")
}

# ---- CodeBuild-hosted GitHub Actions deploy runner (decision 0009) ----

resource "aws_codeconnections_connection" "github" {
  name          = "sonophile-github"
  provider_type = "GitHub"
}

resource "aws_cloudwatch_log_group" "codebuild" {
  name              = "/aws/codebuild/sonophile-deploy"
  retention_in_days = 14
  log_group_class   = "STANDARD"
}

resource "aws_codebuild_project" "deploy" {
  name           = "sonophile-deploy"
  description    = "Hosts the deploy job of the GitHub Actions Deploy workflow (a CodeBuild-hosted GitHub Actions runner). See docs/deploy.md."
  service_role   = aws_iam_role.codebuild.arn
  build_timeout  = 20
  queued_timeout = 480
  encryption_key = "arn:aws:kms:${var.aws_region}:${data.aws_caller_identity.current.account_id}:alias/aws/s3"

  artifacts {
    type = "NO_ARTIFACTS"
  }

  cache {
    type = "NO_CACHE"
  }

  environment {
    type                        = "ARM_CONTAINER"
    image                       = "aws/codebuild/amazonlinux-aarch64-standard:3.0"
    compute_type                = "BUILD_GENERAL1_SMALL"
    image_pull_credentials_type = "CODEBUILD"
    privileged_mode             = false
  }

  source {
    type                = "GITHUB"
    location            = var.github_repository_url
    report_build_status = false
    insecure_ssl        = false

    auth {
      type     = "CODECONNECTIONS"
      resource = aws_codeconnections_connection.github.arn
    }
  }

  logs_config {
    cloudwatch_logs {
      status     = "ENABLED"
      group_name = aws_cloudwatch_log_group.codebuild.name
    }
  }
}

resource "aws_codebuild_webhook" "deploy" {
  project_name = aws_codebuild_project.deploy.name

  filter_group {
    filter {
      type    = "EVENT"
      pattern = "WORKFLOW_JOB_QUEUED"
    }

    filter {
      type    = "WORKFLOW_NAME"
      pattern = "^Deploy$"
    }
  }
}
