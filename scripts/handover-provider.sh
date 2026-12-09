#!/usr/bin/env bash
# Switch Luna's live chat provider. Prints secret names and the proof's model id. Never prints a secret value.
# Usage: handover-provider.sh handover-grok|handover-claude|handover-openai
set -euo pipefail

WHICH="${1:-}"
PROJECT_REF="${PROJECT_REF:-eqdigvzbljofxznqtfia}"
if [ "$WHICH" != "handover-grok" ] && [ "$WHICH" != "handover-claude" ] && [ "$WHICH" != "handover-openai" ]; then
  echo "::error::Use handover-grok, handover-claude or handover-openai."
  exit 1
fi
if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ]; then
  echo "::error::SUPABASE_ACCESS_TOKEN is not set — the provider was not changed."
  exit 1
fi

NAMES=$(supabase secrets list --project-ref "$PROJECT_REF" --output json | jq -r '.[].name')
echo "Secret names present:"
printf '%s\n' "$NAMES" | grep -E '^(XAI_API_KEY|ANTHROPIC_API_KEY|OPENAI_API_KEY|LUNA_PROVIDER|LUNA_GROK_MODEL|LUNA_OPENAI_MODEL)$' | sort || true

has() { printf '%s\n' "$NAMES" | grep -qx "$1"; }

if [ "$WHICH" = "handover-grok" ] && ! has XAI_API_KEY; then
  echo "::error::XAI_API_KEY is not on this project. Chat stays on its current provider."
  exit 1
fi
if [ "$WHICH" = "handover-openai" ] && ! has OPENAI_API_KEY; then
  echo "::error::OPENAI_API_KEY is not on this project. Add it under Edge Functions secrets. Chat stays on its current provider."
  exit 1
fi

load_check_key() {
  local raw
  raw=$(curl -sf -X POST "https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query" \
    -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}" -H "Content-Type: application/json" \
    -d '{"query":"select cron_key from public.push_keys where id = 1"}')
  if ! CHECK_KEY=$(printf '%s' "$raw" | node scripts/handover-check-key.mjs); then
    echo "::error::The check key could not be read. The provider was not changed."
    exit 1
  fi
  echo "::add-mask::$CHECK_KEY"
  ANON=$(node scripts/handover-anon.mjs)
}

ask() {
  curl -sS -m 120 -w '\n%{http_code}' -X POST "https://${PROJECT_REF}.supabase.co/functions/v1/assist" \
    -H "content-type: application/json" \
    -H "authorization: Bearer ${ANON}" \
    -H "apikey: ${ANON}" \
    -H "x-check-key: ${CHECK_KEY}" \
    --data "$1" | node scripts/handover-summarise.mjs
}

load_check_key

if [ "$WHICH" = "handover-openai" ]; then
  supabase secrets set --project-ref "$PROJECT_REF" --yes LUNA_PROVIDER=openai
  echo "LUNA_PROVIDER=openai. Restore with handover-grok. The key itself was not set by this script."
elif [ "$WHICH" = "handover-grok" ]; then
  echo "Catalogue check before the switch:"
  CATALOGUE=$(ask '{"task":"grok-model-access"}')
  echo "$CATALOGUE"
  if ! printf '%s' "$CATALOGUE" | grep -q '"ok":true'; then
    echo "::error::The xAI catalogue check failed. Chat stays on its current provider."
    exit 1
  fi
  supabase secrets set --project-ref "$PROJECT_REF" --yes LUNA_PROVIDER=grok LUNA_GROK_MODEL=grok-4.7
  echo "LUNA_PROVIDER=grok and LUNA_GROK_MODEL=grok-4.7. Restore with handover-claude."
else
  supabase secrets set --project-ref "$PROJECT_REF" --yes LUNA_PROVIDER=claude
  echo "LUNA_PROVIDER=claude. The Claude adapter is the rollback."
fi

echo "Refreshing assist and the parked-job worker so they read the provider."
supabase functions deploy assist --project-ref "$PROJECT_REF" --yes
supabase functions deploy colleague-job --project-ref "$PROJECT_REF" --no-verify-jwt --yes

if [ "$WHICH" = "handover-claude" ]; then
  exit 0
fi

TODAY=$(date -u +%F)
echo "Proof reply, using the configured provider:"
PROOF=$(ask "{\"task\":\"colleague\",\"turns\":[{\"role\":\"person\",\"text\":\"Hello Luna.\"}],\"images\":[],\"focus\":\"\",\"today\":\"${TODAY}\"}")
echo "$PROOF"
if [ "$WHICH" = "handover-openai" ] && printf '%s' "$PROOF" | grep -Eq '"model":"(gpt-|o[0-9])'; then
  echo "Handover proved: the live colleague reply used ChatGPT."
  exit 0
fi
if [ "$WHICH" = "handover-grok" ] && printf '%s' "$PROOF" | grep -Eq '"model":"grok[-.]'; then
  echo "Handover proved: the live colleague reply used Grok."
  exit 0
fi
if printf '%s' "$PROOF" | grep -Eq '"code":"(check_allowance|monthly_budget|budget_unavailable)"'; then
  echo "::warning::The provider secret was set. The proof reply was not sent because the exam allowance or the monthly budget refused it."
  exit 0
fi
if [ "$WHICH" = "handover-openai" ]; then
  echo "::error::The proof reply was not served by ChatGPT. Restoring LUNA_PROVIDER=grok."
  supabase secrets set --project-ref "$PROJECT_REF" --yes LUNA_PROVIDER=grok
else
  echo "::error::The proof reply was not served by Grok. Restoring LUNA_PROVIDER=claude."
  supabase secrets set --project-ref "$PROJECT_REF" --yes LUNA_PROVIDER=claude
fi
supabase functions deploy assist --project-ref "$PROJECT_REF" --yes
supabase functions deploy colleague-job --project-ref "$PROJECT_REF" --no-verify-jwt --yes
exit 1
