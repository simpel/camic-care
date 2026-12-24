#!/bin/sh
set -e

# Coolify's pre-deployment command runs in the *old* container, which has the
# old migrations, so the new image applies its own before serving. If this
# fails the container never turns healthy and the old one keeps the traffic.
export DIRECT_URL="${DIRECT_URL:-$DATABASE_URL}"
(cd /migrate && node_modules/.bin/prisma migrate deploy)

exec "$@"
