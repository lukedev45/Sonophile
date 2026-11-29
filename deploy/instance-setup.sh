#!/bin/bash
# EC2 user data: runs once, as root, on the instance's first boot (Amazon Linux
# 2023, arm64). Installs Docker, Docker Compose and the ECR credential helper,
# and prepares /opt/sonophile.
#
# The compose file, the Caddyfile and the TLS certificate are copied onto the
# instance afterwards through Session Manager (docs/deploy.md). The certificate
# key must never go in user data, which anyone allowed to describe the instance
# can read.
set -euo pipefail

# Not packaged for Amazon Linux 2023, so download the official release binary,
# pinned by version and checked against its published SHA-256.
COMPOSE_VERSION=v5.7.1
COMPOSE_SHA256=f2f49f903240895fa764c0dca3a14548b754ad9426f6b609ccaf55ec5a3aa2a5

dnf install -y docker amazon-ecr-credential-helper jq

# Bound Docker container logs by default so an 8 GiB root volume cannot fill up.
mkdir -p /etc/docker
cat >/etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF

systemctl enable --now docker

mkdir -p /usr/local/lib/docker/cli-plugins
compose=/usr/local/lib/docker/cli-plugins/docker-compose
curl --fail --silent --show-error --location --output "$compose" \
  "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-aarch64"
echo "${COMPOSE_SHA256}  ${compose}" | sha256sum --check --strict
chmod 755 "$compose"

# This account's ECR registry in this Region, read from the instance metadata
# (IMDSv2) so that no account ID is hard-coded here.
imds_token=$(curl --fail --silent --show-error --request PUT \
  --header "X-aws-ec2-metadata-token-ttl-seconds: 60" \
  http://169.254.169.254/latest/api/token)
identity=$(curl --fail --silent --show-error \
  --header "X-aws-ec2-metadata-token: ${imds_token}" \
  http://169.254.169.254/latest/dynamic/instance-identity/document)
account_id=$(jq --raw-output .accountId <<<"$identity")
region=$(jq --raw-output .region <<<"$identity")
registry="${account_id}.dkr.ecr.${region}.amazonaws.com"

mkdir -p /opt/sonophile /etc/sonophile/certs
chmod 700 /etc/sonophile/certs
echo "REGISTRY=${registry}" >/opt/sonophile/.env

# Docker authenticates to this registry through the credential helper, which
# uses the instance role: no `docker login`, and no token stored on disk.
mkdir -p /root/.docker
cat >/root/.docker/config.json <<EOF
{
  "credHelpers": {
    "${registry}": "ecr-login"
  }
}
EOF

echo "instance-setup.sh finished: $(docker --version); $(docker compose version)"
