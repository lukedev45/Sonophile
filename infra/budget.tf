# Imported at its current live limit ($20.0 USD) with zero changes; raise to
# $30.0 in a separate post-import change once imported cleanly.
resource "aws_budgets_budget" "monthly" {
  name              = "My Monthly Cost Budget"
  budget_type       = "COST"
  billing_view_arn  = "arn:aws:billing::${data.aws_caller_identity.current.account_id}:billingview/primary"
  limit_amount      = "20.0"
  limit_unit        = "USD"
  metrics           = ["UnblendedCost"]
  time_unit         = "MONTHLY"
  time_period_start = "2026-11-01_00:00"
  time_period_end   = "2087-06-15_00:00"

  filter_expression {
    not {
      dimensions {
        key    = "RECORD_TYPE"
        values = ["Credit", "Refund"]
      }
    }
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 85
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }

  lifecycle {
    ignore_changes = [
      time_period_start,
      time_period_end,
    ]
  }
}
