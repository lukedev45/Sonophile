# ---- RDS PostgreSQL 18 (sonophile-db) ----

resource "aws_security_group" "db" {
  name        = "sonophile-db"
  description = "PostgreSQL access from sonophile-web only"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.web.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_db_subnet_group" "db" {
  name        = "sonophile-db-subnets"
  description = "Default VPC subnets for sonophile-db"
  subnet_ids  = data.aws_subnets.default.ids
}

# PostgreSQL 18 on RDS enforces rds.force_ssl = 1 as a system default
# (Source = "system"), so sonophile-pg18 has zero user-overridden parameters in
# AWS. Keeping a dedicated custom parameter group avoids replacing the DB's
# group if we add custom PostgreSQL overrides later.
resource "aws_db_parameter_group" "pg18" {
  name        = "sonophile-pg18"
  family      = "postgres18"
  description = "Sonophile PostgreSQL 18 with forced TLS"
}

# Master password is never stored in HCL or Terraform state; /sonophile/prod/*
# Parameter Store runtime secrets stay out-of-band too (decision 0036).
resource "aws_db_instance" "db" {
  identifier                          = "sonophile-db"
  engine                              = "postgres"
  engine_version                      = "18.3"
  instance_class                      = "db.t4g.micro"
  allocated_storage                   = 20
  storage_type                        = "gp3"
  storage_encrypted                   = true
  db_name                             = "sonophile"
  username                            = "sonophile_admin"
  port                                = 5432
  availability_zone                   = "eu-north-1a"
  multi_az                            = false
  publicly_accessible                 = false
  db_subnet_group_name                = aws_db_subnet_group.db.name
  vpc_security_group_ids              = [aws_security_group.db.id]
  parameter_group_name                = aws_db_parameter_group.pg18.name
  option_group_name                   = "default:postgres-18"
  backup_retention_period             = 7
  backup_window                       = "01:52-02:22"
  maintenance_window                  = "sun:02:53-sun:03:23"
  auto_minor_version_upgrade          = true
  deletion_protection                 = true
  skip_final_snapshot                 = false
  final_snapshot_identifier           = "sonophile-db-final"
  copy_tags_to_snapshot               = false
  performance_insights_enabled        = false
  monitoring_interval                 = 0
  iam_database_authentication_enabled = false
  ca_cert_identifier                  = "rds-ca-rsa2048-g1"
  network_type                        = "IPV4"
  backup_target                       = "region"
  database_insights_mode              = "standard"
  engine_lifecycle_support            = "open-source-rds-extended-support"

  lifecycle {
    # Master password is managed out of band and never stored in Terraform.
    # Auto minor version upgrades may advance 18.x during maintenance windows.
    ignore_changes = [
      password,
      engine_version,
    ]
  }
}

# ---- Amazon SES v2 domain identity (sonophile.co.uk) ----

resource "aws_sesv2_email_identity" "domain" {
  email_identity = "sonophile.co.uk"

  dkim_signing_attributes {
    next_signing_key_length = "RSA_2048_BIT"
  }
}
