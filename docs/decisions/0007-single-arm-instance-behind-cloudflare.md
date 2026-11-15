# 0007. Host on one ARM EC2 instance in eu-north-1 behind Cloudflare

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke (Region, instance type, plan); settings recommended by the agent
- **Phase / brief:** Phase 0, Brief 0.3

## Context

Brief 0.3 sets the target: one small EC2 instance running the container, behind Cloudflare, with nothing that has a running cost beyond that (no load balancer, no NAT gateway, no RDS). The AWS project is fixed to the Region eu-north-1 and is on the free plan, with $100 of credits.

## Decision

- **Instance:** `t4g.micro` (Graviton ARM, 2 vCPU, 1 GiB), the cheapest suitable type at $6.28 a month (`t3.micro`, x86: $7.88). Amazon Linux 2023, no SSH key pair.
- **Instance settings:**
  - IMDSv2 required with hop limit 1, so containers cannot reach the instance role's credentials (AWS's general advice of hop limit 2 is for containers that need the metadata service).
  - CPU credits `standard`, so bursts throttle instead of adding charges.
  - Encrypted 8 GiB gp3 volume.
- **Network:** an Elastic IP (`13.61.160.155`). The security group allows TCP 443 from Cloudflare's 15 published IPv4 ranges only. Port 22 is closed.
- **Cloudflare:**
  - proxied `A` record for `sonophile.co.uk`
  - SSL mode **Full (strict)**, using a Cloudflare Origin Certificate (ECC, 15 years) that Caddy presents on the instance
  - Always Use HTTPS
  - minimum TLS 1.2

## Alternatives considered

- **`t3.micro` (x86):** about $1.60 a month more.
- **IPv6-only, to avoid the $3.65-a-month public IPv4 charge:** not worth the extra complexity for now.

## Consequences

- Expected cost is about $10.70 a month (instance $6.28, IPv4 $3.65, volume $0.67, ECR under $0.10), plus about $0.02 per deploy.
- **The free plan must be upgraded before it ends** (about 6 months from sign-up, or sooner if the credits run out), or the account is closed and the site goes down.
- A single instance has no redundancy. Each deploy causes under a second of downtime.
- Images must be built for arm64.
- Verified: port 22 is closed, and direct HTTPS to the instance's IP, even with the right host name, times out.
