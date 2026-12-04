locals {
  # Published Cloudflare IPv4 ranges (https://www.cloudflare.com/ips-v4/).
  # Only Cloudflare may reach TCP 443 on the EC2 instance (decision 0007).
  cloudflare_ipv4_cidrs = [
    "173.245.48.0/20",
    "103.21.244.0/22",
    "103.22.200.0/22",
    "103.31.4.0/22",
    "141.101.64.0/18",
    "108.162.192.0/18",
    "190.93.240.0/20",
    "188.114.96.0/20",
    "197.234.240.0/22",
    "198.41.128.0/17",
    "162.158.0.0/15",
    "104.16.0.0/13",
    "104.24.0.0/14",
    "172.64.0.0/13",
    "131.0.72.0/22",
  ]
}

resource "aws_security_group" "web" {
  name        = "sonophile-web"
  description = "HTTPS from Cloudflare only"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "Cloudflare"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = local.cloudflare_ipv4_cidrs
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_instance" "app" {
  ami                         = data.aws_ssm_parameter.al2023_arm64_ami.value
  instance_type               = "t4g.micro"
  subnet_id                   = "subnet-0fa53a17dcd709bc1"
  vpc_security_group_ids      = [aws_security_group.web.id]
  iam_instance_profile        = aws_iam_instance_profile.instance.name
  associate_public_ip_address = true
  ebs_optimized               = false
  monitoring                  = false
  source_dest_check           = true
  user_data                   = file("${path.module}/../deploy/instance-setup.sh")

  credit_specification {
    cpu_credits = "standard"
  }

  # IMDSv2 required; hop limit 2 lets the app container obtain short-lived
  # instance-role credentials for SES with zero static AWS keys (decision 0028).
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 8
    iops                  = 3000
    throughput            = 125
    encrypted             = true
    delete_on_termination = true
    tags = {
      Name = "sonophile"
    }
  }

  tags = {
    Name = "sonophile"
  }

  # Never replace the running EC2 instance when newer AL2023 AMIs are published
  # or when deploy/instance-setup.sh comments change (also avoids AWS provider v6
  # plaintext user_data diffs on import).
  lifecycle {
    ignore_changes = [
      ami,
      user_data,
      user_data_base64,
    ]
  }
}

resource "aws_eip" "app" {
  domain = "vpc"

  tags = {
    Name = "sonophile"
  }
}

resource "aws_eip_association" "app" {
  allocation_id = aws_eip.app.id
  instance_id   = aws_instance.app.id
}
