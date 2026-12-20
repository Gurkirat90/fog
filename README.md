# Fog Mode

Fog Mode tells a passenger with two trains whether the connection is safe, whether to line up a backup, or whether the information is too stale to trust. It compares both trains against the time needed to change platforms, and a delay to the onward train can restore a connection that looked impossible a minute earlier. It never books or cancels a ticket.

Live demo: https://mae68q2fch.execute-api.us-east-1.amazonaws.com/demo/

```sh
npm ci
npm start
```

Then open http://127.0.0.1:4173/ and choose **Try a sample journey**. No AWS account, email address or PNR is needed locally. The server binds to loopback only and stores journeys in `.demo/journeys.sqlite`.

## Features

- **One shared decision engine** (`domain/`): orders observations, expires reports after 10 minutes, lets confirmed events override forecasts, deduplicates repeats, and compares the gap against a 12-18 minute walking allowance (both bounds tight).
- **Live trains, any connecting station** (`app/loko.ts`): real schedules and running status from the Loko railway API, no key required. Pick From, Connecting and To stations plus two train numbers in searchable dropdowns; the server polls both trains every minute (`FOG_LOKO_POLL_MS`).
- **Reachable backups, honestly labelled**: later departures from the connecting station that fit the allowance, marked verified or scheduled-to-verify, with seat availability always unknown.
- **Alerts that match the card**: a version change supersedes any pending alert and enqueues exactly one new one. Locally it lands in a test inbox; in AWS it goes to SNS email.
- **Side-effect-free exploration**: scrub to an earlier report time and try a longer walking allowance in preview. Nothing changes until you explicitly apply it.
- **Interactive route map**: the two routes plotted from real station coordinates, with pan, zoom and tappable stations. A schematic junction diagram is used for the synthetic demo trains.
- **Offline saved card**: the last assessment is kept on device with its timestamp, and ages honestly when reports go stale.

## Run locally

Requirements: Node.js 24.14.0 (pinned in `.nvmrc` and `package.json` engines).

```sh
npm ci
npm start
```

`PORT=4174 npm start` changes the port (default 4173). `FOG_TICK_MS` sets the synthetic replay tick (default 8000). Stop with Ctrl+C.

## Usage

### Synthetic demo

Choose **Try a sample journey**, enable **local test inbox alerts**, then **Start replay**. Each tick advances one simulated minute (18 December 2026, Asia/Kolkata): at 18:11 the eight-minute gap flips the card to **Prepare the backup now** with the 19:25 backup, the duplicate update keeps decision v2 with one warning, and at 18:13 the onward delay restores the plan at v3.

### Real trains

In a fresh session choose **Enter dated services**. Pick From, Connecting and To stations from the dropdowns, enter two 5-digit train numbers with their dates at the connecting station, then **Assess connection**. The map redraws as you type. Live trips poll every minute once monitoring starts.

### Operator CLI

```sh
npm run operator -- trace TRIP_ID   # decisions, deliveries, inbox for one journey
npm run operator -- reset TRIP_ID   # new run for one trip, consent cleared
npm run operator -- pause           # pause the local scheduler
npm run operator -- resume
```

Copy `TRIP_ID` from **Journey reference** on the card.

## Tests

```sh
npm test                    # 59 tests: engine, HTTP, lifecycle, delivery, Loko adapter, SSR card
npm run replay --silent     # 26 hand-labelled comparisons, expected vs actual
npm run scorecard --silent  # independent fixture scorecard with denominators
npm run package:aws         # Lambda bundle plus static web assets for SAM
```

The scorecard currently records 0/3 false warnings, 0/6 missed warnings and 3/12 unknown decisions (all three designed unknowns handled). Human task times and real-world accuracy are unmeasured; the five-traveller study in `evidence/06/traveller-study.md` is designed but not yet run.

## Architecture

One TypeScript evaluator owns the recommendation; HTTP handlers, the local timer, EventBridge Scheduler and historical preview all call it. The browser polls the stored card about once per second.

```mermaid
flowchart TD
    Browser["React + shadcn passenger card"] --> API["Local HTTP server or API Gateway + Lambda"]
    API --> Journey["Trip lifecycle and assessment"]
    Clock["Local timer / Loko poller or EventBridge + Lambda"] --> Journey
    Journey --> Engine["Shared decision evaluator"]
    API --> Preview["Read-only historical preview"]
    Preview --> Engine
    Journey --> Store["SQLite or DynamoDB: trip, decision, pending alert"]
    API --> Store
    Store --> Worker["Alert worker: claim, recheck consent and version"]
    Worker --> Local["Local test inbox"]
    Worker --> SNS["AWS SNS -> confirmed private email"]
```

| Component | Where | Responsibility |
|---|---|---|
| Decision engine | `domain/` | Freshness, confirmed precedence, allowance, backup ranking |
| Journey and API | `app/` | Trip lifecycle, versioned decisions, pending alerts, preview |
| Live adapter | `app/loko.ts` | Loko schedules/live status to dated observations |
| Passenger UI | `web/` | Card, tiles, map, preview controls, offline assessment |
| Local runtime | `local/` | SQLite, timer, Loko poller, simulated inbox |
| Cloud | `cloud/`, `template.yaml`, `ops/` | API Gateway, 4 Lambdas, DynamoDB, Scheduler, SNS |

## Deploy (AWS)

Stack `fog-mode-demo` in `us-east-1` (API Gateway, Lambda, DynamoDB, EventBridge Scheduler, SNS, CloudWatch Logs, IAM). The API is public while the demo window is open; alerts still go only to the single confirmed subscriber email, matched by SHA-256 digest.

```sh
python ops/cloud.py deploy   # needs SAM CLI, boto3, AWS_REGION, FOG_ACCOUNT; asks for the demo email
python ops/cloud.py check    # verify the SNS subscription after confirming the email
python ops/cloud.py pause    # disable the schedule
```

Pushes to `main` also redeploy via GitHub Actions (`.github/workflows/deploy.yml`) once the repo secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `RECIPIENT_DIGEST` are set, with tests gating the deploy.

> [!WARNING]
> The SNS subscriber email for the deployed stack is still a placeholder digest. Alerts will not send until a real address is subscribed and the stack parameter is updated with its digest.

## Notes and limitations

- Same-station connections only. No seat guarantee, no booking or cancellation, no PNR or location tracking.
- Loko is a community API over public enquiry sources, used under its user-initiated-use terms. Production use needs a partnered data agreement; the poller is deliberately gentle (two requests per journey per minute).
- An email already in flight can arrive after a recovery, and an ambiguous SNS retry can duplicate. Both are documented in `evidence/03/alert-trace.md`.
- The deployed demo window ends at the stack's `EndUtc` (rolling 30 days per deploy); after that the handlers refuse work and the schedule stops.

See `CONTEXT.md` for the decision log, `Fog-Mode-PRD.md` for requirements, `evidence/06/qa.md` for acceptance results, and `demo-script.pdf` / `writeup.pdf` for the presenter script and full write-up.
