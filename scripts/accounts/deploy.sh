#!/usr/bin/env bash
# Deploys the accounts Edge Functions through the Supabase Management API. RUN ONLY ON THE ORCHESTRATOR'S GO (it changes the real project).
# No credential appears here: the environment's network proxy adds the credential header for api.supabase.com, so this script sends none.
# Usage: scripts/accounts/deploy.sh [--dry-run]   (dry run prints what would be sent; no network)
set -eu
cd "$(dirname "$0")/../.."
REF="$(python3 -I -c 'import json;print(json.load(open("scripts/accounts/config.json"))["supabaseProjectRef"])')"
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
for fn in owner-admin delete-me; do
  F="supabase/functions/$fn/index.ts"; [ -f "$F" ] || { echo "missing $F"; exit 2; }
  # verify_jwt true: the platform rejects calls with no valid user token before our code runs
  URL="https://api.supabase.com/v1/projects/$REF/functions/deploy?slug=$fn"
  if [ $DRY = 1 ]; then echo "DRY: POST $URL  file=$F (multipart: metadata{name,entrypoint_path=index.ts,verify_jwt=true} + file)"; continue; fi
  curl -sS -f -X POST "$URL" -F "metadata={\"name\":\"$fn\",\"entrypoint_path\":\"index.ts\",\"verify_jwt\":true};type=application/json" -F "file=@$F;filename=index.ts" -o /dev/null -w "$fn deploy HTTP %{http_code}\n"
done
echo "done. Next: run the live checks (owner-admin refuses a non-Owner token; delete-me refuses the Owner and a code session)."
