# Declarative imports for existing hand-created Phase 0/4 resources (PR 2).
# Every resource below is imported with zero changes and zero replacements.

# ---- ECR ----

import {
  to = aws_ecr_repository.app
  id = "sonophile"
}

import {
  to = aws_ecr_lifecycle_policy.app
  id = "sonophile"
}

import {
  to = aws_ecr_registry_scanning_configuration.registry
  id = data.aws_caller_identity.current.account_id
}

# ---- Compute ----

import {
  to = aws_security_group.web
  id = "sg-0aa8354e7d2c45af3"
}

import {
  to = aws_instance.app
  id = "i-0ff0d702a147c229c"
}

import {
  to = aws_eip.app
  id = "eipalloc-006e20715a97bf709"
}

import {
  to = aws_eip_association.app
  id = "eipassoc-0555fcc560923a8dd"
}

# ---- IAM ----

import {
  to = aws_iam_role.instance
  id = "sonophile-instance"
}

import {
  to = aws_iam_instance_profile.instance
  id = "sonophile-instance"
}

import {
  to = aws_iam_role_policy_attachment.instance_ssm_core
  id = "sonophile-instance/arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

import {
  to = aws_iam_role_policy.instance_ecr_pull
  id = "sonophile-instance:ecr-pull"
}

import {
  to = aws_iam_role_policy.instance_ssm_params
  id = "sonophile-instance:ssm-prod-params"
}

import {
  to = aws_iam_role_policy.instance_ses_send
  id = "sonophile-instance:ses-send-email"
}

import {
  to = aws_iam_role.codebuild
  id = "sonophile-codebuild-deploy"
}

import {
  to = aws_iam_role_policy.codebuild_deploy
  id = "sonophile-codebuild-deploy:deploy"
}

# ---- Deploy pipeline ----

import {
  to = aws_ssm_document.deploy
  id = "Sonophile-Deploy"
}

import {
  to = aws_codeconnections_connection.github
  id = "arn:aws:codeconnections:${var.aws_region}:${data.aws_caller_identity.current.account_id}:connection/${var.codeconnections_connection_id}"
}

import {
  to = aws_cloudwatch_log_group.codebuild
  id = "/aws/codebuild/sonophile-deploy"
}

import {
  to = aws_codebuild_project.deploy
  id = "arn:aws:codebuild:${var.aws_region}:${data.aws_caller_identity.current.account_id}:project/sonophile-deploy"
}

import {
  to = aws_codebuild_webhook.deploy
  id = "sonophile-deploy"
}

# ---- Budget ----

import {
  to = aws_budgets_budget.monthly
  id = "${data.aws_caller_identity.current.account_id}:My Monthly Cost Budget"
}

# ---- Database and SES (PR 3) ----

import {
  to = aws_security_group.db
  id = "sg-052f4bf84dae51668"
}

import {
  to = aws_db_subnet_group.db
  id = "sonophile-db-subnets"
}

import {
  to = aws_db_parameter_group.pg18
  id = "sonophile-pg18"
}

import {
  to = aws_db_instance.db
  id = "sonophile-db"
}

import {
  to = aws_sesv2_email_identity.domain
  id = "sonophile.co.uk"
}
