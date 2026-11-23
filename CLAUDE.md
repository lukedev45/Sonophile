@AGENTS.md

## AWS

Before any AWS advice, AWS CLI commands or infrastructure change, load the `aws-project-guidance` skill (`.claude/skills/aws-project-guidance/SKILL.md`). This project's AWS account works only in its own Region, eu-north-1: never propose resources in another Region (except AWS WAF and CloudWatch Logs in us-east-1 for global resources), Lambda@Edge, CloudFormation StackSets, cross-Region replication or multi-Region KMS keys, or Route 53 geolocation, latency or failover routing.
