output "ecr_repository_url" {
  description = "ECR repository URL for Sonophile images."
  value       = aws_ecr_repository.app.repository_url
}

output "ec2_instance_id" {
  description = "EC2 instance ID running Caddy and Sonophile."
  value       = aws_instance.app.id
}

output "elastic_ip" {
  description = "Static public IPv4 address pointed to by Cloudflare."
  value       = aws_eip.app.public_ip
}

output "web_security_group_id" {
  description = "Security group ID attached to the EC2 web instance."
  value       = aws_security_group.web.id
}

output "codebuild_project_name" {
  description = "CodeBuild project hosting the Deploy workflow runner."
  value       = aws_codebuild_project.deploy.name
}

output "rds_endpoint" {
  description = "Private RDS PostgreSQL 18 endpoint hostname."
  value       = aws_db_instance.db.address
}

output "db_security_group_id" {
  description = "Security group ID attached to the RDS PostgreSQL 18 instance."
  value       = aws_security_group.db.id
}

output "ses_domain_identity_arn" {
  description = "Amazon SES v2 domain identity ARN for sonophile.co.uk."
  value       = aws_sesv2_email_identity.domain.arn
}

output "alarms_sns_topic_arn" {
  description = "SNS topic ARN receiving CloudWatch alarm notifications."
  value       = aws_sns_topic.alarms.arn
}

output "app_log_group_name" {
  description = "CloudWatch Log Group receiving Next.js app container logs."
  value       = aws_cloudwatch_log_group.app.name
}

output "caddy_log_group_name" {
  description = "CloudWatch Log Group receiving Caddy reverse-proxy logs."
  value       = aws_cloudwatch_log_group.caddy.name
}
