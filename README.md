# Restful

The friend who stays up: reads the raw overnight data your wearable throws away
(full-resolution SpO2, respiration, heart rate, HRV), screens it for the sleep
apnea signature against your own baseline, and texts you like a person — an
all-clear with one data-grounded tip on good nights, a calm escalation with a
doctor-ready summary when a pattern builds.

**Live (primary):** https://tryrestful.vercel.app
**Live (backup):** https://restful.grayocean-56c7908e.westus2.azurecontainerapps.io

## Architecture

- **Data via Merge Agent Handler (MCP)** — `lib/merge.ts` speaks JSON-RPC to
  `ah-api.merge.dev`; the demo timeline (14 nights, apnea signature building over
  the last six) is fetched through the **GitHub connector**, real ring data
  through the **Oura connector** (`/api/live` probes it). Direct-fetch fallback
  exists purely as demo insurance and logs when used.
- **Deterministic screening, generative voice** — `lib/analysis.ts` extracts
  features (desaturation events, events/hour, worst 60-min window, HR-settle
  time…) and fires the escalation rule reproducibly; `lib/agent.ts` gives the
  findings a human voice (four moods: normal / watching / escalate / follow-up).
- **iMessage-style web chat** (`components/Chat.tsx`) — the product face while
  Photon is down. "wake up ▸" advances the demo timeline night by night.
- **Doctor summary** (`/summary/[day]`) — print-styled one-pager: narrative,
  stat row, worst-hour SpO2 trace, per-night event chart, flagged-night table.

## Channels

The agent is channel-agnostic (`lib/channels/`): the web chat pulls, push channels
fan out via `broadcast()`. Live push channel: **Telegram** (`TELEGRAM_BOT_TOKEN`,
`TELEGRAM_CHAT_ID`, webhook at `/api/telegram` guarded by
`TELEGRAM_WEBHOOK_SECRET`). On the phone: `/wake` advances the demo night and
delivers that morning's text as a real push; `/day N` jumps the timeline;
anything else is conversation. Laptop-triggered push while filming:
`GET /api/push?day=13&key=<PUSH_KEY>`.

## Devices & multi-user

Anyone onboards at `/connect`: **Oura** via Merge magic link (per-user Merge
registered user), or **Garmin** (Venu 3, Venu 2 Plus, any Pulse-Ox Garmin) via a
one-shot Garmin Connect import — credentials used transiently, never stored;
nights persist as JSON blobs in Azure Blob Storage under `garmin/<slug>/`.
Registry: Azure Table Storage (one row per user, atomic upsert). Telegram `/link <code>` ties a chat to a
user; **Vercel Cron (7 AM PT daily → `/api/push?auto=1`) sends every linked
user their own real morning report automatically.** Garmin imports get the full
curve pipeline (worst-hour windows); Oura uses breathing-disturbance-index.

## Photon (iMessage) recovery

Photon's API was down during the build window. The channel adapter
(`lib/channels/photon.ts`) is wired and env-gated:

1. Set `PHOTON_ENABLED=1`, `PHOTON_PROJECT_ID`, `PHOTON_PROJECT_SECRET`.
2. Provisioned number (coupon `hackwithphoton`) delivers to `DEMO_PHONE`.
3. Morning pushes then also go to iMessage via `broadcast()`; inbound replies
   need the `spectrum-ts` stream worker pointed at `/api/chat`.

## Env

`MERGE_API_KEY`, `MERGE_MCP_URL` (demo user), `MERGE_MCP_URL_LIVE` (ring owner),
`OPENAI_API_KEY`, `LLM_MODEL`, `DATA_REPO_OWNER/NAME`, `DATA_REF`, `AZURE_STORAGE_CONNECTION_STRING` (pin to data
commit SHA), `AZURE_STORAGE_CONNECTION_STRING` (user registry + imported
nights), `TELEGRAM_BOT_TOKEN`, `PHOTON_*`, `PUSH_KEY`, `CRON_SECRET`,
`DEMO_PHONE`, optional `APP_BASE_URL`.

## Deploy (Azure Container Apps)

```sh
az acr build -r stillbreathingcr25887 -t restful:vN . --no-logs
az containerapp update -n restful -g still-breathing-rg \
  --image stillbreathingcr25887.azurecr.io/restful:vN
```
