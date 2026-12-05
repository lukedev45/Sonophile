# ---- CloudWatch Log Groups (30-day retention) ----

resource "aws_cloudwatch_log_group" "app" {
  name              = "/sonophile/app"
  retention_in_days = 30
}

resource "aws_cloudwatch_log_group" "caddy" {
  name              = "/sonophile/caddy"
  retention_in_days = 30
}

# ---- SNS topic and email subscription for alarms ----

resource "aws_sns_topic" "alarms" {
  name = "sonophile-alarms"
}

# After `terraform apply`, AWS sends one confirmation email to var.alert_email;
# notifications start once Luke confirms the subscription link.
resource "aws_sns_topic_subscription" "alarms_email" {
  topic_arn = aws_sns_topic.alarms.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# ---- CloudWatch Alarms (5 production alarms; inside Always Free 10-alarm tier) ----

resource "aws_cloudwatch_metric_alarm" "ec2_status_check_system" {
  alarm_name          = "sonophile-ec2-status-check-system"
  alarm_description   = "EC2 underlying hardware check failed; triggers automatic EC2 recovery and alerts Luke."
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "missing"

  dimensions = {
    InstanceId = aws_instance.app.id
  }

  alarm_actions = [
    "arn:aws:automate:${var.aws_region}:ec2:recover",
    aws_sns_topic.alarms.arn,
  ]
  ok_actions = [aws_sns_topic.alarms.arn]
}

resource "aws_cloudwatch_metric_alarm" "ec2_cpu_credits_low" {
  alarm_name          = "sonophile-ec2-cpu-credits-low"
  alarm_description   = "t4g.micro CPU credit balance below 30 (sustained load risk before baseline throttling)."
  namespace           = "AWS/EC2"
  metric_name         = "CPUCreditBalance"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  threshold           = 30
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    InstanceId = aws_instance.app.id
  }

  alarm_actions = [aws_sns_topic.alarms.arn]
  ok_actions    = [aws_sns_topic.alarms.arn]
}

resource "aws_cloudwatch_metric_alarm" "rds_cpu_high" {
  alarm_name          = "sonophile-rds-cpu-high"
  alarm_description   = "RDS PostgreSQL CPU utilisation at or above 80% for 15 minutes."
  namespace           = "AWS/RDS"
  metric_name         = "CPUUtilization"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 3
  threshold           = 80
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    DBInstanceIdentifier = aws_db_instance.db.identifier
  }

  alarm_actions = [aws_sns_topic.alarms.arn]
  ok_actions    = [aws_sns_topic.alarms.arn]
}

resource "aws_cloudwatch_metric_alarm" "rds_free_storage_low" {
  alarm_name          = "sonophile-rds-free-storage-low"
  alarm_description   = "RDS free storage below 2 GiB (out of 20 GiB allocated)."
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  threshold           = 2147483648
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    DBInstanceIdentifier = aws_db_instance.db.identifier
  }

  alarm_actions = [aws_sns_topic.alarms.arn]
  ok_actions    = [aws_sns_topic.alarms.arn]
}

resource "aws_cloudwatch_metric_alarm" "rds_connections_high" {
  alarm_name          = "sonophile-rds-connections-high"
  alarm_description   = "RDS connections at or above 60 (db.t4g.micro max ~108; app pool max is 5)."
  namespace           = "AWS/RDS"
  metric_name         = "DatabaseConnections"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  threshold           = 60
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"

  dimensions = {
    DBInstanceIdentifier = aws_db_instance.db.identifier
  }

  alarm_actions = [aws_sns_topic.alarms.arn]
  ok_actions    = [aws_sns_topic.alarms.arn]
}
