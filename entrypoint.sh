#!/bin/sh
set -e

case "$SERVICE_NAME" in
  api)
    exec node apps/api/dist/main.js ;;
  storefront)
    exec pnpm --filter @magicalmails/storefront run start ;;
  admin)
    exec pnpm --filter @magicalmails/admin run start ;;
  *)
    echo "Unknown or unset SERVICE_NAME: '$SERVICE_NAME'. Expected 'api', 'storefront', or 'admin'." >&2
    exit 1
    ;;
esac
