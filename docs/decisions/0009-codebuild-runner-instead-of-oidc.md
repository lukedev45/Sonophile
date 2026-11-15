# 0009. Run the deploy job on a CodeBuild runner because OIDC is blocked

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke, choosing between three options the agent laid out
- **Phase / brief:** Phase 0, Brief 0.3 (deviation from the brief)

## Context

Brief 0.3 specifies that GitHub Actions authenticates to AWS through OIDC, with a narrowly scoped IAM role and no long-lived AWS keys in GitHub.

Creating the GitHub OIDC provider failed: `iam:CreateOpenIDConnectProvider` was refused "with an explicit deny in a service control policy". The AWS project's managed guardrail policies, for both the Free Tier and the Paid Plan, contain a statement `DenyIAMRestrictedActions` that includes `iam:*Provider*`. Those policies cannot be modified. The only documented way to remove them is to activate AWS advanced features, which:

- requires upgrading to the paid plan first, and neither step can be undone
- rules out spend limits
- turns the account into an AWS Organizations management account

Source: <https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html>

## Decision

The `deploy` job in `deploy.yml` runs on an AWS CodeBuild-hosted GitHub Actions runner instead of a GitHub-hosted runner:

- **CodeBuild project `sonophile-deploy`** (`deploy/codebuild-project.json`): an ARM small machine (2 vCPU, 4 GiB) with the Amazon Linux 2023 image.
- **Credentials:** the job gets short-lived credentials from the project's role, `sonophile-codebuild-deploy`. Its trust policy accepts only that project (`aws:SourceAccount` and `aws:SourceArn`), and its permissions are the same narrow ones the OIDC role would have had, plus this project's logs and the GitHub connection.
- **GitHub connection:** through CodeConnections (`sonophile-github`) and the AWS Connector for GitHub app, installed on `lukedev45/Sonophile` only.
- **Webhook filter** (`deploy/codebuild-webhook-filters.json`): only queued jobs from the workflow named `Deploy`.

## Alternatives considered

- **Activate advanced features so OIDC works:** keeps the brief exactly as written, but makes an irreversible change to the account for one feature.
- **Move the whole pipeline into AWS (CodePipeline and CodeBuild with a buildspec):** could be tied to the `main` branch, but is further from the brief and adds more AWS concepts.
- **IAM user access keys in GitHub secrets:** forbidden by the brief.
- **IAM Roles Anywhere:** not among the services the free plan allows.

## Consequences

- No AWS keys or other AWS secrets are stored in GitHub; the brief's goal holds. Verified: no GitHub secrets, and no AWS key patterns anywhere in the git history.
- **Credentials are scoped by workflow name, not branch.** AWS documents branch (`HEAD_REF`) filters only for push and pull-request events, not queued jobs. In this repo that is the same real boundary, because branch protection is not enforced and anyone who can push a branch can push to `main`.
- Cost: $0.00365 per minute on CodeBuild's ARM small machine, about $0.02 per deploy.
- On CodeBuild a port published with `docker run --publish` is not reachable on the job's `localhost`. The first deploy failed on that, and the smoke test now runs inside the container (PR #4).
- The AWS app must be **installed** on the repository, not just authorised, or CodeBuild cannot create its webhook (found during setup).
- `deploy/codebuild-runner.test.ts` fails if the `runs-on` label, the project name and the workflow-name filter drift apart. Without it, deploys would hang waiting for a runner.
