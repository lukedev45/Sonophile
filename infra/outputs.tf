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
