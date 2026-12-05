# ---- EC2 instance role (sonophile-instance) ----

data "aws_iam_policy_document" "instance_trust" {
  statement {
    sid     = "AllowEc2ToAssumeThisRole"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "instance" {
  name                 = "sonophile-instance"
  description          = "Sonophile EC2 instance: Systems Manager and ECR pull"
  max_session_duration = 3600
  assume_role_policy   = data.aws_iam_policy_document.instance_trust.json
}

resource "aws_iam_instance_profile" "instance" {
  name = "sonophile-instance"
  role = aws_iam_role.instance.name
}

resource "aws_iam_role_policy_attachment" "instance_ssm_core" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "instance_ecr_pull" {
  statement {
    sid       = "GetEcrLoginToken"
    effect    = "Allow"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid    = "PullFromSonophileRepositoryOnly"
    effect = "Allow"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:GetDownloadUrlForLayer",
    ]
    resources = [aws_ecr_repository.app.arn]
  }
}

resource "aws_iam_role_policy" "instance_ecr_pull" {
  name   = "ecr-pull"
  role   = aws_iam_role.instance.name
  policy = data.aws_iam_policy_document.instance_ecr_pull.json
}

data "aws_iam_policy_document" "instance_ssm_params" {
  statement {
    sid     = "ReadSonophileProdParametersOnly"
    effect  = "Allow"
    actions = ["ssm:GetParametersByPath"]
    resources = [
      "arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:parameter/sonophile/prod",
      "arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:parameter/sonophile/prod/*",
    ]
  }

  statement {
    sid       = "DecryptProdParametersViaSsmOnly"
    effect    = "Allow"
    actions   = ["kms:Decrypt"]
    resources = ["arn:aws:kms:${var.aws_region}:${data.aws_caller_identity.current.account_id}:key/*"]

    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["ssm.${var.aws_region}.amazonaws.com"]
    }
  }
}

resource "aws_iam_role_policy" "instance_ssm_params" {
  name   = "ssm-prod-params"
  role   = aws_iam_role.instance.name
  policy = data.aws_iam_policy_document.instance_ssm_params.json
}

data "aws_iam_policy_document" "instance_ses_send" {
  statement {
    sid       = "SendMagicLinksFromSonophileDomainOnly"
    effect    = "Allow"
    actions   = ["ses:SendEmail"]
    resources = [aws_sesv2_email_identity.domain.arn]

    condition {
      test     = "StringLike"
      variable = "ses:FromAddress"
      values   = ["*@sonophile.co.uk"]
    }
  }
}

resource "aws_iam_role_policy" "instance_ses_send" {
  name   = "ses-send-email"
  role   = aws_iam_role.instance.name
  policy = data.aws_iam_policy_document.instance_ses_send.json
}

data "aws_iam_policy_document" "instance_cloudwatch_logs" {
  statement {
    sid    = "WriteContainerLogsToSonophileLogGroupsOnly"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:DescribeLogStreams",
      "logs:PutLogEvents",
    ]
    resources = [
      "${aws_cloudwatch_log_group.app.arn}:*",
      "${aws_cloudwatch_log_group.caddy.arn}:*",
    ]
  }
}

resource "aws_iam_role_policy" "instance_cloudwatch_logs" {
  name   = "cloudwatch-logs"
  role   = aws_iam_role.instance.name
  policy = data.aws_iam_policy_document.instance_cloudwatch_logs.json
}

# ---- CodeBuild deploy runner role (sonophile-codebuild-deploy) ----

data "aws_iam_policy_document" "codebuild_trust" {
  statement {
    sid     = "AllowOnlyTheSonophileDeployCodeBuildProject"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["codebuild.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceArn"
      values   = ["arn:aws:codebuild:${var.aws_region}:${data.aws_caller_identity.current.account_id}:project/sonophile-deploy"]
    }
  }
}

resource "aws_iam_role" "codebuild" {
  name                 = "sonophile-codebuild-deploy"
  description          = "Sonophile deploy job on CodeBuild: push to ECR, run Sonophile-Deploy"
  max_session_duration = 3600
  assume_role_policy   = data.aws_iam_policy_document.codebuild_trust.json
}

data "aws_iam_policy_document" "codebuild_deploy" {
  statement {
    sid       = "GetEcrLoginToken"
    effect    = "Allow"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid    = "PushToSonophileRepositoryOnly"
    effect = "Allow"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:CompleteLayerUpload",
      "ecr:DescribeImages",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
    ]
    resources = [aws_ecr_repository.app.arn]
  }

  statement {
    sid     = "RunOnlyTheDeployDocumentOnlyOnThisInstance"
    effect  = "Allow"
    actions = ["ssm:SendCommand"]
    resources = [
      "arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:document/${aws_ssm_document.deploy.name}",
      aws_instance.app.arn,
    ]
  }

  statement {
    sid       = "ReadTheDeployResult"
    effect    = "Allow"
    actions   = ["ssm:GetCommandInvocation"]
    resources = ["*"]
  }

  statement {
    sid    = "WriteThisProjectsBuildLogsOnly"
    effect = "Allow"
    actions = [
      "logs:CreateLogGroup",
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = [
      aws_cloudwatch_log_group.codebuild.arn,
      "${aws_cloudwatch_log_group.codebuild.arn}:*",
    ]
  }

  statement {
    sid    = "UseTheGitHubConnectionOnly"
    effect = "Allow"
    actions = [
      "codeconnections:GetConnection",
      "codeconnections:GetConnectionToken",
    ]
    resources = [aws_codeconnections_connection.github.arn]
  }

  statement {
    sid     = "ReadSentryDeployTokenOnly"
    effect  = "Allow"
    actions = ["ssm:GetParameter"]
    resources = [
      "arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:parameter/sonophile/deploy/SENTRY_AUTH_TOKEN",
    ]
  }

  statement {
    sid       = "DecryptSentryDeployTokenViaSsmOnly"
    effect    = "Allow"
    actions   = ["kms:Decrypt"]
    resources = ["arn:aws:kms:${var.aws_region}:${data.aws_caller_identity.current.account_id}:key/*"]

    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["ssm.${var.aws_region}.amazonaws.com"]
    }
  }
}

resource "aws_iam_role_policy" "codebuild_deploy" {
  name   = "deploy"
  role   = aws_iam_role.codebuild.name
  policy = data.aws_iam_policy_document.codebuild_deploy.json
}
