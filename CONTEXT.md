# Fog Mode | Project context

**Purpose.** Read this file when opening or resuming the build. It records the current state of the product, what was verified, and the next safe place to resume. Keep it at the repository root. Paths below are relative to that root.

## Handoff at a glance

| Field | Current value |
|---|---|
| Product requirements | `Fog-Mode-PRD.md`, especially §3 and “Release gates and demo” |
| Build instructions | `Fog-Mode-Codex-Prompts.md`, numbered Prompts 1–7 and correction procedure |
| Last verified milestone | Prompt 6 local QA PASS. 55 tests, three Chrome regression flows and a byte-reproducible independent fixture scorecard. Reserved-service fallback and overnight date defects fixed. Human 0/5; partner field validation pending. AWS and real inbox BLOCKED. [Acceptance results](evidence/06/qa.md) |
| Next action | Prompt 7. Start from a clean checkout or isolated source copy, install the pinned runtime/dependencies, run the tests and compare the regenerated Stage 6 scorecard before packaging the demo. Obtain authorised AWS/inbox details and official organiser requirements for their respective gates. |
| Project root | The directory containing this file, `package.json` and `template.yaml`. Run project commands here. |
| Revision | Standalone Fog Mode Git repository. Use `git status --short --branch` and `git log -1 --oneline` for the current checkout. Prior stages ran as untracked files under an enclosing home-directory repository. |
| Toolchain | D04 below. `npm start` serves the local card. `npm run replay --silent` runs the domain oracle. `template.yaml` describes the AWS slice. |

## Inspected baseline

At the start of Prompt 2 the complete tree consisted of this seed-derived handoff, the two named inputs above and `.DS_Store` (Finder metadata). No project Git directory, applicable repository instruction file, source, fixtures, package manifest, lockfile, tests, CI, AWS template or deployment scripts were present. The tracked index, staged diff and unstaged tracked diff under this folder were empty. An empty tracked diff cannot establish the contents of an untracked file. Ledger entry 001 fingerprints the supplied documents. Stage 1 edited only this file. Prompt 2 confirmed both source fingerprints and found no intervening code or repository instructions.

## Product contract

- Help a passenger decide whether to keep an onward reservation, prepare a fallback, or verify an uncertain update while still approaching the interchange.
- First release covers one same-station transfer at NDLS and visibly synthetic, dated winter services. Compare both trains and include time to alight, cross platforms and board. Unknown platforms widen the estimated allowance. Scheduled and verified alternatives must be distinguishable.
- Reference case: expected arrival 18:32, onward departure 18:40, allowance 12–18 minutes. An 8-minute gap triggers backup preparation. A fresh 19:00 onward departure leaves 28 minutes and restores the original plan. Duplicate input produces no new warning decision.
- Preserve the PRD's inclusive tight boundaries, confirmed-event precedence, stale-data state, optional outcome, offline timestamp and side-effect-free preview. Every alert, card and explanation must refer to the same decision.
- The real AWS path includes API Gateway, Lambda, EventBridge Scheduler, DynamoDB and SNS. Demo inputs can be simulated. Cloud invocation, persistence and email receipt require actual evidence.
- The passenger keeps control of the reservation. The demo requires no PNR, ticket upload, location tracking or seat guarantee. Keep contact details separate from journey analytics.
- Partner distribution, pricing, measured speed-up and the value of accumulating outcomes are hypotheses. Place commercial pilot work behind the PRD's validation gates.

## How to maintain this file

1. At session start, read the latest user direction, repository instructions, PRD, this file and the relevant source. Inspect the project-scoped status, current staged and unstaged diffs, untracked files and any new history before starting that stage. Preserve existing work. If paths changed, resolve them from the repository.
2. Product intent comes from the current user direction and accepted PRD. Source and reproducible checks establish implementation state. For a PRD revision or direct user change, log the source/date, superseded decision and affected acceptance checks. Mark affected evidence stale until rerun. Before editing a module that conflicts with the brief, record its actual behaviour, reproduction and expected requirement. Adopt routine reversible assumptions with a reason and a test. Surface consequential product conflicts to the owner.
3. After each cohesive change, correction or interrupted attempt, update the snapshot and append a ledger entry. Group related file edits into one entry. Keep historical decisions and corrections traceable. Record changed behaviour, relevant paths, the check and result, failures, and the next action. Use relative paths and synthetic or redacted identifiers.
4. A PASS requires observed acceptance evidence for the stated environment. Distinguish local, cloud, inbox and human observations. Record command, working directory if needed, result and a stable evidence pointer. If a manual step or permission is missing, mark that check BLOCKED with the smallest needed action. Continue independent checks.
5. For handoff, leave one unambiguous next action, actual run commands, open failures, and enough information to recreate the last successful scenario. Never put secrets, full recipient addresses, private account identifiers or reusable trip access tokens in this file.

## Stage register

Use NOT STARTED, IN PROGRESS, PASS, FAIL or BLOCKED for each gate. Record partial results separately, for example “local PASS, cloud BLOCKED”. A skipped test has no passing result.

| Stage | Deliverable | Status | Evidence / remaining work |
|---|---|---|---|
| 1 | Context, inventory and acceptance map | PASS | Ledger 001, verified inventory, G1–G5 and reference replay |
| 2 | Data contracts and decision engine | PASS | Local build, tests and deterministic replay. See evidence/02 and ledger 002–003. |
| 3 | First passenger journey end to end on AWS | BLOCKED | Local browser/timer/store/mock inbox PASS. Package and SAM lint PASS. AWS, SNS and actual inbox evidence outstanding. See `evidence/03/alert-trace.md`. |
| 4 | Journey lifecycle and alert reliability | PASS | Local lifecycle, worker, session isolation, browser and regression checks. See evidence/04/lifecycle.md and tests.txt in that directory. |
| 5 | Mobile interaction and exploration | PASS locally | G1 and D verified in Chrome on phone and desktop widths. `evidence/05/judge-walkthrough.md` records the direct IRCTC homepage limitation. |
| 6 | Independent QA and value measurement | Local PASS · human PENDING | [All acceptance items](evidence/06/qa.md), [fixture results](evidence/06/replay-scorecard.md), [five-traveller kit](evidence/06/traveller-study.md), [future partner protocol](evidence/06/partner-validation.md). |
| 7 | Reproducible release and submission package | NOT STARTED | Track artefacts and external submission separately |

## Acceptance and evidence index

The five numbered rows follow the PRD’s “Release gates and demo” in order. The latest result, environment and evidence for each numbered gate and supporting contract are in [the Stage 6 acceptance results](evidence/06/qa.md). The AWS trace, real receipt, recording, human observations and field validation remain outstanding.

| PRD gate | Accountable owner | Observable acceptance check | Evidence destination |
|---|---|---|---|
| G1 · A judge can complete the journey | Prompt 5, passenger UI (Prompt 3 delivers sample) | From a fresh session, open the sample in one tap without sign-in or PNR. See the assessment before opt-in. At the risk change, read the action and reason, inspect both reports, then find the reachable 19:25 backup with seat status unknown. Run on phone and desktop widths. | `evidence/05/judge-walkthrough.md` with screenshots |
| G2 · The replay proves the decision | Prompt 2, decision engineer (Prompt 3 verifies delivery) | Run the reference replay twice with a fixed clock. Compare against hand-written expectations for gap, action and logical warning count. Add one expired leg, both tight endpoints and an empty eligible shortlist with enquiry handoff. | Local PASS · `evidence/02/replay.txt`, `fixtures/ndls.ts`, `fixtures/scenarios.ts`. Run `npm run replay --silent`. |
| G3 · AWS is visible | Prompt 7, release engineer (Prompt 3 supplies cloud and inbox trace) | Play the labelled demo end to end in under 3 minutes. Target ~20 s passenger, 80 s decision/recovery, 35 s AWS event and received email, 25 s result or outstanding validation. Match scheduled input, Lambda invocation, DynamoDB decision, card and received SNS email by identifiers/version. Record provider acceptance and actual receipt separately. | `evidence/03/alert-trace.md` and `evidence/07/demo.mp4` with measured duration |
| G4 · Value is measured | Prompt 6, independent QA lead | Score pre-labelled replay cases with denominators for false/missed warnings and unknowns, plus notice in minutes to the action deadline. Separately compare five travellers on equivalent cases, alternating Fog Mode and usual two-screen lookup order. Record correct action and usable backup, elapsed time, lookups and mistaken cancellations per traveller, then report paired results and medians. Missing observations leave the human track pending. | `evidence/06/replay-scorecard.md` and `evidence/06/traveller-study.md` |
| G5 · Commercial expansion has its own gate | Prompt 6, validation plan owner. Future pilot owner and consenting partner own execution. | Assign by journey party, compare normal service with and without Fog Mode, preserve existing alerts in both groups. Predefine contacts per 1,000 eligible trips and guardrails on incorrect warnings and verification failures. Report uncertainty, disruption-day effects and missing outcomes. Require measurable incremental benefit, viable margin and paid pilot conversion to expand. | `evidence/06/partner-validation.md` for protocol and future results. Weekend deliverable is the plan. |

### Supporting engineering checks

| Contract | Owner | Evidence destination and check |
|---|---|---|
| A · Domain | Prompt 2 | G2 replay plus tests of service date/stop identity, midnight, late ingestion, confirmed-event precedence, missing reports, extra allowance and candidate eligibility. Local PASS · expiry and regression checks in `tests/domain.test.ts`, results in `evidence/02/domain-tests.txt`. |
| B · Delivery | Prompt 3 | G3 alert trace. Check local, scheduled AWS processing, atomic decision/pending-alert write, provider acceptance and confirmed inbox separately. |
| C · Lifecycle | Prompt 4 | `evidence/04/lifecycle.md`. Race two workers, replay late input after recovery, expire a leg without new input, switch monitoring and close a trip with an alert pending. Check coalescing, supersession, terminal state, trip isolation and voluntary outcomes. Record the ambiguous-email-retry caveat. |
| D · Interaction | Prompt 5 | G1 walkthrough also covers manual station correction, keyboard/touch, reduced motion and offline reload with saved timestamp. Preview and scrub history without changing the live version, preference or alert count. Explicit apply updates the allowance. |
| E · Validation | Prompt 6 | G4 scorecard and paired study, independent of evaluator-generated expectations. |
| F · Reproduction | Prompt 7 | `evidence/07/release.md`. Reproduce install, tests, sample, reset, AWS validation and authorised smoke test from an isolated copy. Verify video, links, pause and scoped cleanup guidance. Record demo, submission readiness and actual external submission separately. |

## Reference replay

Use the synthetic service date **2026-12-18**, display zone **Asia/Kolkata** (UTC+05:30), and the visible label **Demo journey** throughout. A arrives at NDLS on platform 1. B and backup C depart NDLS platform 2 for the same synthetic destination DEMO-EAST. All three run that date. C is a timetable-only 19:25 service to verify, with seat availability unknown. Apply D02 with zero extra minutes. The passenger is still inbound, monitoring B, and has neither boarded the onward train nor ended monitoring. For this fixture the ingestion and source instants coincide unless stated otherwise. Evaluate each row after its listed observations have arrived.

| Replay clock (IST) | Input and setup | Independently expected result |
|---|---|---|
| 18:10 | Seed A1 and B1, each reported at 18:10. A expects 18:12 arrival and B expects 18:40 departure. Open the sample. | 28 minutes. Persist and display “Keep the original plan” as the previous comfortable decision. Zero warning decisions. |
| 18:10, after first assessment | Passenger explicitly opts into changed-action alerts for this trip. For the inbox track, a private designated recipient has confirmed the SNS subscription. | Enrollment is separate from opening the sample. The first warning requires active monitoring, the saved comfortable baseline and opt-in for delivery. |
| 18:11 | A2 changes expected arrival to 18:32. B1 still predicts 18:40. | 8 minutes available, 4–10 minutes short. “Prepare the backup now”. Earliest feasible candidate departure time is 18:50 using the upper allowance. Offer C at 19:25 to check. Exactly one logical warning. |
| 18:12 | Deliver A2 again with its original ID, payload and 18:11 source time. | Same actionable decision/version. Warning count stays one. |
| 18:13 | B2 changes expected departure to 19:00. A2 is two minutes old and still predicts 18:32. | Both reports are fresh. 28 minutes available, 10 beyond the upper allowance. Restore “Keep the original plan” with a recovery decision and recovery notification for the opted-in trip. Total backup warnings still one. |

**First fixture result.** At 18:11 IST, `eight-minute-gap` produces gap 8, allowance [12, 18], “Prepare the backup now”, and scheduled backup C at 19:25 with seats unknown. The executable reference replay also ingests an older B report at 18:14 after recovery. The persisted history retains it and the passenger stays on v3.

## Implemented domain contract

| Path | Contract for later callers |
|---|---|
| `domain/model.ts` | Dated service, station/stop and arrival/departure call, immutable synthetic timetable, passenger state, report and confirmed change. Instants require a full date, time and UTC offset. `serviceDate` is the origin operating date. The scheduled call must fall on its declared day offset in India. `displayIST` renders Asia/Kolkata. |
| `domain/history.ts` | Append immutable event IDs with source time, ingestion time, source label and revision. Identical redeliveries retain first receipt. Conflicting reuse of an ID is rejected. For each dated call, filter to ingestion at or before the clock. Order by source instant, then revision, then lexically greater event ID. Retain every distinct late event. Keep the latest confirmed change separately from times. A confirmed running correction can clear a cancellation. Actual times take precedence over forecasts. |
| `domain/decision.ts` | Call `evaluate({trip, history, candidates, asOf, previous})`. Provide the trip settings and timetable known at that instant. For a historical preview, omit the optional previous decision or supply its historical predecessor. The result includes leg identities, predicted/scheduled/actual times, provenance and ages, confirmed changes, allowance, uncertainty, action, reason, gap, backup or absence reason, enquiry flag and decision version. |
| `local/history-file.ts` | Single-writer local JSON checkpoint, written by temporary file and rename. The replay reloads accepted events after each batch. Prompt 3 owns concurrent, atomic decision and pending-alert writes in DynamoDB. |
| `fixtures/ndls.ts`, `fixtures/scenarios.ts` | Dated synthetic inputs and independent expected outputs for the sequential trip and isolated cases. `scripts/replay.ts` runs both through the public evaluator, prints expected and actual results and exits nonzero on mismatch. |

**Decision order.** Close completed trips first. Reject invalid transfers, including a different Delhi terminal. A confirmed onward cancellation or departure while still inbound calls for a later service. Confirmed departure with unknown boarding asks the passenger. Verify an inbound cancellation or named missing, invalid, stale or already-passed prediction. With usable evidence, compare the unrounded gap to the inclusive tight interval. A negative gap between two plausible predictions warrants preparing a backup. Completed and confirmed-event actions can still be returned when the estimates are stale.

**Demo assumptions.** Predictions expire at age **≥ 10 minutes** from source time. Tests cover 9:59.999, 10:00.000 and 10:00.001. Timetable-only primary estimates require verification. Confirmed facts persist. At NDLS, either unknown platform widens the base range to **12–24 minutes**. Add the passenger’s whole, nonnegative extra minutes to both bounds. These ranges are illustrative.

**Backup selection.** Require the destination, exact interchange, correct dated call and a different service. Exclude departed/cancelled services, unusable forecasts and candidates beyond the itinerary’s explicit inclusive search deadline. A next-day station call can qualify when its date/offset and overnight search window agree. Require a future, later departure reachable using that candidate’s own upper allowance. After confirmed departure use the current clock as the lower time limit. After cancellation use the original scheduled departure. Prefer fresh verified predictions, then earlier departure, then lexically smaller dated call key. A timetable candidate carries “scheduled to verify”, unknown seats and an enquiry handoff.

**Decision identity.** Version starts at 1. The action, named verification reason, selected backup identity, its evidence class and departure minute define a meaningful change. A change of monitored service also gets a new decision version. A display refresh updates the ages and assessment instant while preserving the action version and its change time. A recovery increments the version. The replay’s warning count measures distinct logical backup warnings. Prompt 3 owns consent, delivery and inbox evidence.

## Decisions and assumptions

| ID | Decision or assumption | Reason / scope | Revisit when |
|---|---|---|---|
| D01 | NDLS same-station synthetic pilot | Accepted PRD scope | A licensed feed and another station are approved |
| D02 | Known transfer 12–18 min, sample extra allowance +5 min, freshness limit 10 min | Illustrative demo parameters | Real feed cadence and observed transfer times are available |
| D03 | Shared decision object drives screen and notifications | Required for consistent passenger advice | Decision contract changes |
| D04 | TypeScript for the shared evaluator, Lambda handlers and small React client built with Vite. Use npm with a lockfile, TypeScript compiler and Node's test runner. Pin local Node.js 24.14.0 LTS and SAM Lambda runtime `nodejs24.x`. | One evaluator and fixture set serve the CLI, API and preview. SAM describes the required AWS services without a separate infrastructure language. [Node release](https://nodejs.org/en/blog/release/v24.14.0) · [Lambda runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html) | Prompt 2 materialises the local pin and dependencies. Prompt 3 adds SAM. |

## Reproduction and operations

**Verified inspection commands.** Run from the project root. These commands require no dependencies from the proposed application.

```sh
pwd
rg --files --hidden --no-ignore -g '!.git' | LC_ALL=C sort
for f in CONTEXT.md Fog-Mode-PRD.md Fog-Mode-Codex-Prompts.md; do test -r "$f" && test -s "$f" || exit 1; done
git rev-parse --show-toplevel
git -c core.fsmonitor=false status --short --branch --untracked-files=all -- .
git -c core.fsmonitor=false ls-files -- .
git -c core.fsmonitor=false diff --stat -- .
git -c core.fsmonitor=false diff --cached --stat -- .
shasum -a 256 Fog-Mode-PRD.md Fog-Mode-Codex-Prompts.md
node --version
npm --version
```

**Local domain commands.** Use the runtime in `.nvmrc`. On this Mac, Stage 2 unpacked it under `/private/tmp`. In this workspace the verified setup was:

```sh
export PATH=/private/tmp/node-v24.14.0-darwin-arm64/bin:$PATH
node --version
npm --version
npm ci --offline --cache /private/tmp/fog-mode-npm --no-audit --no-fund
npm run build
node --test --test-name-pattern=eight-minute-gap dist/tests/domain.test.js
npm test
npm run replay --silent
```

The temporary runtime and npm cache are host-local. For a fresh machine provision the version in `.nvmrc` and use `npm ci` with registry access. Prompt 3 added lockfile-pinned React, AWS SDK, browser-test and build dependencies. The default shell here still selects Node v23.10.0 unless the path is set. The Stage 2 run used npm 11.9.0.

**Determinism evidence.** `npm run replay --silent` produced the saved `evidence/02/replay.txt`. Repeating that command and comparing stdout with `cmp` yielded identical bytes (SHA-256 `79d17ae1c5a0838abfb48be8ac60609f1bbf5469853c1f7009818e0c8ea2d05b`). Tests also compare full decisions at fixed clocks and reload history across replay steps. The reference versions were 1 → 2 → 2 → 3 → 3 with one logical warning. Prompt 3 browser and delivery results appear below. The traveller study remains pending.

## Prompt 3 passenger walkthrough

Open **http://127.0.0.1:4173/** on this Mac. To start the server from the project root with the pinned Node runtime, run:

```sh
export PATH=/private/tmp/node-v24.14.0-darwin-arm64/bin:$PATH
npm ci --offline --cache /private/tmp/fog-mode-npm --no-audit --no-fund
npm start
```

On another machine install Node from `.nvmrc` and use `npm ci` with registry access. Keep the server terminal open. In the browser:

1. Choose **Try a sample journey**. Check the dated comfortable v1 assessment and **Alerts off**.
2. Choose **Enable local test inbox alerts**, then **Start replay**. Skipping enrollment still updates the card. The local timer advances one simulated minute per eight real seconds. The AWS schedule uses one real minute per tick. The browser polls the stored decision every second.
3. At 18:11 IST, read v2 and the 19:25 scheduled backup with unknown seats. The repeated A2 at 18:12 refreshes ages and keeps v2. At 18:13, B2 moves departure to 19:00 and restores v3. A2 is two minutes old and B2 is fresh at recovery. The scripted recovery appears there. Stage 4 continues checking freshness while monitoring remains open. Later verify alerts can appear if you leave the trip running.
4. Open **Journey reference** and copy the public trip ID. In another terminal at this root, use the commands below. Trace includes local notification bodies and publication IDs. Reset preserves this browser session, increments its run and clears consent. Pause and resume control the local timer for this demo installation.

```sh
npm run operator -- trace TRIP_ID
npm run operator -- reset TRIP_ID
npm run operator -- pause
npm run operator -- resume
```

### Slice implementation and checks

| Layer | Paths and observed behaviour |
|---|---|
| Passenger entry | `web/main.tsx`, `web/style.css`, `app/http.ts`. Same-origin sample creation, opt-in, replay start and polling. An HttpOnly session cookie authorises access to its journey. The card and notifications consume the stored domain decision. |
| Processing | `app/journey.ts` calls the Stage 2 evaluator and reuses the NDLS fixture. A scheduled time identifies one advancing slot. Source observation IDs coalesce the repeated event. Each tick checks freshness, including the duplicate tick. Historical decision snapshots are kept on version changes. The Stage 4 timer now continues past recovery until the predictions have expired. |
| Storage | `local/store.ts` uses SQLite in ignored `.demo/`. `cloud/store.ts` uses one bounded DynamoDB item per journey, a sparse work index and 24-hour TTL. A conditional create or revision-checked replacement atomically commits observations, decision and pending outbox. Consent, dispatch and worker updates participate in the same revision check. |
| Delivery | `cloud/handlers.ts` separates API, clock, worker and IAM-only operator entry points. A worker claims a 60-second lease, rechecks consent/current version, then publishes the stored recommendation. The key is trip/run/decision version. Superseded pending deliveries are skipped. An accepted email can duplicate if its acknowledgement or subsequent write is lost. A publish already in flight can cross a reset or recovery. |
| Deployment | `template.yaml`, `ops/package.mjs` and `ops/cloud.py`. Stack owns the regional API, functions, roles, table/index, SNS topic, log group with seven-day retention and bounded schedule/group. The operator helper creates the topic's designated subscription. SAM's managed artifact bucket is shared deployment infrastructure. Local infrastructure validation used us-east-1 only as a lint region. |
| Evidence | `evidence/03/browser.json`, `evidence/03/warning-card.png`, `evidence/03/local-trace.json`, `evidence/03/alert-trace.md`. The trace document contains the exact AWS completion procedure and the distinct blocked tracks. |

**Verified local commands.** From the project root with the pinned runtime, `npm test` passed 39 tests. `npm run replay --silent` matched the saved Stage 2 output byte-for-byte. `npm run package:aws` built the React assets and bundled all four Lambda handlers. The API bundle served the HTML and both compiled assets. With the server running and Chrome installed, `node scripts/browser.mjs` drove the normal passenger buttons through the actual local timer. The following command validated the packaged template offline on this machine:

```sh
__SAM_CLI_APP_DIR=/private/tmp/fog-sam-meta SAM_CLI_TELEMETRY=0 AWS_EC2_METADATA_DISABLED=true /private/tmp/fog-stage3-tools/bin/sam validate --lint --region us-east-1 --template-file template.yaml
```

## Stage 4 operating contract

- The browser and both HTTP adapters use the API contract in `evidence/04/lifecycle.md`. `app/catalog.ts` resolves dated services and the shared station. `app/lifecycle.ts` owns passenger transitions. `web/Lifecycle.tsx` exposes manual entry, allowance, monitoring target, closure and optional feedback. The shared evaluator remains responsible for the recommendation.
- Each run stores its booked and monitored services separately. Consent is opt-in and revocable. A passenger change quietly recomputes the card and supersedes obsolete queued work. A feed-driven material change to the named backup (service, evidence class or departure minute) queues one new version when enrolled. Refreshing ages alone retains the version. A snapshot records the original warning time and reason. The browser-render acknowledgement and provider acceptance are distinct exposure signals. Only an explicit outcome report supplies an outcome.
- Completing the replay leaves the passenger trip open. B-late arrives at 18:14 with an older source time. The scheduler then advances the simulated clock without new observations. A2 expires at 18:21 and B2 at 18:23. Once every fixture prediction has expired, the timer can leave the work index. Operator reset starts a new run. Legacy Stage 3 finished runs keep their frozen replay until the owner selects **Resume monitoring**. Existing ready/running rows default to their booked A/B journey.
- The sparse work index and a persisted continuation cursor limit each clock invocation to sixteen trips. Each visited open replay advances at most one simulated minute per distinct increasing slot. At load above sixteen the simulation progresses more slowly. SQLite and DynamoDB use revision-checked row writes. A size guard at 200,000 JSON bytes on passenger allowance/target edits preserves room for the remaining fixed feed, closure and outcome within the DynamoDB item. The demo clock, reset and dispatch are operator/backend controls.
- End or board atomically saves one terminal decision, removes consent and supersedes pending/sending entries. Only render acknowledgements and voluntary feedback can subsequently add passenger evidence to that run. A known pre-acceptance failure retries on a future dispatch after backoff. An uncertain send keeps its lease until expiry. A late worker's success can record a receipt against its own claim but cannot replace a newer claim or current decision.
- Verified commands, HTTP examples, browser walkthrough and local gate results are in `evidence/04/lifecycle.md` and `evidence/04/tests.txt`. Runtime roles and AWS resources are unchanged from Stage 3. Cloud execution, SNS publication and real receipt still need the authorised environment and confirmed private subscriber.

## Stage 5 passenger interaction

- Entry and actions use the authenticated API in `app/http.ts`. The normal card reads the stored decision. `web/Assessment.tsx` presents the transfer timeline, evidence, previous action and fallback. `web/Lifecycle.tsx` handles station correction, switching back to the original, boarding and voluntary feedback. The separate **Monitor backup** button inside backup details only changes the dated service under evaluation. **I’m still inbound** posts scoped `/api/inbound` after the evaluator asks about boarding.
- `web/Explore.tsx` freezes the displayed history range when opened. `POST /api/preview` accepts `{tripId,run,asOf,extraMinutes}` with the owning session cookie and normal client header. `app/preview.ts` invokes the live domain evaluator on history ingested by that instant and the most recent passenger configuration known then. The response is a hypothetical decision. Historical selection is limited to the recorded run. For older rows without configuration snapshots, prior decision snapshots recover the monitored calls and recorded action. The preview endpoint performs zero writes. Only **Use this allowance** calls the version-checked allowance mutation for the current trip.
- `web/client.ts` saves the latest acknowledged card and wall-clock save instant in tab-scoped session storage. A separate readable trip/run cookie identifies which cache is eligible. The authorising cookie stays HttpOnly. Access denial clears the saved card. Expired trips and mismatched runs cannot be reopened from that cache. `ops/offline-shell.mjs` builds a service worker that caches only public shell assets. Offline cards distinguish the saved IST timestamp from the simulated railway clock, increase the report ages, flag expired predictions, and omit mutation controls. Only an opted-in number of extra minutes is retained as a device preference.
- Reproduce from the root with `npm run package:aws`, `npm test`, `npm run replay --silent | cmp - evidence/02/replay.txt`, and `node scripts/passenger-browser.mjs`. Start the regular app with `npm start` and open [the passenger card](http://127.0.0.1:4173/). Screens, interaction checks and the external link results are in [the Stage 5 walkthrough](evidence/05/judge-walkthrough.md) and [the browser report](evidence/05/browser.json).
- Minimum measured warning text contrast was 5.01:1. Chrome exercised touch emulation, keyboard operation, focus through polls and reduced motion. Human screen-reader and physical-device testing are pending. Official NTES, seat enquiry and the IRCTC guide opened successfully. Recheck the direct IRCTC booking homepage from the release network after a protocol error here.

## Stage 6 independent QA

The [acceptance map with results](evidence/06/qa.md) covers G1–G5 and A–F. [Written expectations](evidence/06/expectations.md) preceded execution. Node 24.14.0, SQLite, Chrome 159 at 390 × 844 and 1280 × 900, SAM lint and the local scheduled delivery path passed. The manual browser journey ran from two dated services through voluntary outcome and reload. [Local trace](evidence/06/sample-trace.json) joins the warning and recovery to the sample card by trip/run/version and local publication ID.

- The shared evaluator now excludes the still-booked dated service when shortlisting after a monitoring switch. Returning to that original remains an explicit passenger action. Backup details now name the train, origin operating date and NDLS local departure/boarding date. The overnight headline identifies the next day. See the two regression reproductions in the acceptance results.
- Run `npm test` (55/55) and `npm run scorecard --silent | cmp - evidence/06/replay-scorecard.md`. Fourteen checks passed, including two invariance checks. Twelve scored points yielded 0/3 false warnings, 0/6 missed warnings and 3/12 unknown decisions, all three correctly handled. Five warnings had a valid planning deadline, giving 6–11 simulated minutes of notice. A cancelled train had no such deadline. The original 26-comparison replay is byte-identical. A separate empty build directory with a clean lockfile install reproduced the scorecard bytes.
- [Five-traveller protocol](evidence/06/traveller-study.md), [offline materials](evidence/06/study-materials.html) and [blank trial sheet](evidence/06/traveller-results.csv) are ready. Technical smoke of both conditions passed. There are zero human observations, no timing medians and no observed speed-up. The [held-out data and partner pilot plan](evidence/06/partner-validation.md) specifies eligibility, comparable alert volume, assignment, guardrails, uncertainty, cost and paid conversion.
- Release decision: proceed with Stage 7 packaging of the local synthetic demo. A real AWS scheduled write, SNS acceptance and independently confirmed inbox receipt each still need evidence. An email already in flight can be late or duplicated. Live passenger effectiveness and commercial validation remain open.

## Open issues and human actions

| Item | Owner | Current state / next action |
|---|---|---|
| AWS environment and test inbox | Project owner + build agent | No configured SDK credentials, profile, region, authorised target account or designated inbox available. Owner supplies the environment and recipient privately. Use the deployment, confirmation and trace procedure in evidence/03/alert-trace.md. |
| Usability study | Project owner + consenting participants | Ready-to-run offline counterbalanced kit and blank sheet in `evidence/06/`. Zero supplied human trials. Leave paired results pending until observed. |
| Organiser requirements | Release owner | Prompt 7 refers to organiser links in the PRD. Its links cover rail context and existing services only. Identify the event and obtain its official instructions before claiming submission readiness. |

**Future data and buyer validation.** Before expanding, obtain rights to use licensed feeds and aggregate consented outcomes. On held-out journeys compare station-specific observations against the same live feed with a fixed transfer allowance, at comparable warning volume. Count missing outcomes and selection effects. A switch to a backup leaves boarding the original counterfactual. The proposed buyer is a booking platform’s post-booking or customer operations lead. Pricing, savings, distribution, retention and a 10× speed-up remain hypotheses. G4 measures passenger task performance. G5 tests partner economics later.

## Development ledger

Append entries using the following fields. For a correction, reference the superseded decision or entry. A commit reference is useful when one already exists. Uncommitted work can be handed off by naming the changed paths and showing the current diff summary.

| Entry / date | Stage and change | Files or revision | Check, result and environment | Remaining issue / next action |
|---|---|---|---|---|
| 000 / initial seed | Captured the PRD baseline and expected gates | Fog-Mode-PRD.md, CONTEXT.md, Fog-Mode-Codex-Prompts.md | Documentary baseline only | Inspect repository with Prompt 1 |
| 001 / 2026-12-18 | Prompt 1. Populated the supplied seed, preserved entry 000, selected D04 and mapped all five release gates. | Only `CONTEXT.md` edited, uncommitted. SHA-256 of the incoming seed was `0785f400f92fbdda82c34a14278206d3011ce81aa18cd0563436c2d43a715c2c`. | Local documentary PASS. All three input files readable and nonempty. Scoped status and inventory found the four files listed above. PRD gate numbers and titles matched G1–G5, each with a numbered owner, observable result and evidence destination. | Start Prompt 2 with the 18:11 fixture. No application or cloud check has run. |
| 002 / 2026-12-18 | Prompt 2. Verified baseline, pinned local tools, implemented the shared evaluator, dated evidence history and checkpoint/replay. | `package.json`, `package-lock.json`, `.nvmrc`, `.gitignore`, `tsconfig.json`, `domain/`, `local/`, `fixtures/`, `scripts/`, `tests/` | First local build and 31 tests passed. Initial replay matched 25 comparisons. | Reviewed confirmed departure and obsolete forecasts before handoff. |
| 003 / 2026-12-18 | Prompt 2 correction. A future forecast on a departed train could hide a reachable backup. Confirmed departure now invalidates that cutoff. Added checks for malformed reports, empty-shortlist enquiry and negative gaps. | `domain/decision.ts`, `domain/history.ts`, `fixtures/scenarios.ts`, `tests/domain.test.ts`, `evidence/02/` and `CONTEXT.md` | `departed-over-future-forecast` expects C at 19:25 despite an obsolete 19:45 forecast. Final local run passed 34 tests and 26 replay comparisons. Two replay outputs were byte-identical. | Prompt 3 begins at the one-tap sample and comfortable v1 assessment. |
| 004 / 2026-12-18 | Prompt 3. Rechecked Stage 2 replay and built the shared local/AWS passenger path, timer, conditional state/outbox and private delivery adapter. | `app/`, `web/`, `local/`, `cloud/`, `ops/`, `template.yaml`, package files and `tests/slice.test.ts` | Browser observed v1/v2/v2/v3 with one warning. Two local inbox messages matched their publication IDs and decision keys. SAM lint passed. | AWS and inbox evidence require the owner's environment. |
| 005 / 2026-12-18 | Prompt 3 verification. Guarded the card against a poll overtaking a passenger action, bounded delayed cloud work to the demo window, retained decision snapshots on meaningful changes and cleared old generated web assets during packaging. | `app/journey.ts`, `web/main.tsx`, `cloud/handlers.ts`, `scripts/browser.mjs`, `evidence/03/` | Final package, 39 tests, 26 domain comparisons, Chrome replay and local operator checks. Stored warning and recovery correlated in the trace. | Complete Prompt 3 cloud evidence when access arrives. Prompt 4 can independently exercise the same conditional writes and worker lifecycle. |
| 006 / 2026-12-18 | Prompt 4 baseline. After three scheduled ticks the Stage 3 handler sets phase to finished. With the outbox drained the work index drops the row. Advancing another slot returns the same fresh v3. PRD §3 requires verification when either estimate expires. Stage 3 also evaluates fixed A/B calls on each tick. | `app/journey.ts`, `app/http.ts`, local and Lambda adapters | Existing 39 tests and 26 domain comparisons passed. A replay finishing needs to remain distinct from passenger completion. | Implement the session-bound lifecycle, clock-only assessments and failure checks. |
| 007 / 2026-12-18 | Prompt 4. Added manual dated entry, persisted monitoring target and walking preferences, run/session-bound lifecycle, separate outcome/render evidence, timer-only expiry and bounded scheduling. Hardened worker claim, consent and receipt fencing. | `app/`, `domain/model.ts`, `domain/decision.ts`, `local/`, `cloud/`, `web/`, `tests/lifecycle.test.ts`, `scripts/lifecycle-browser.mjs`, `evidence/04/` | 51/51 local tests, 26/26 independent replay comparisons, Chrome manual lifecycle and SAM package/lint. Gate closed a trip with pending work while a second trip continued. Ambiguous retries reproduced two provider accepts for one logical key. | Proceed to Prompt 5. Real AWS and inbox evidence remain pending under Prompt 3. |
| 008 / 2026-12-18 | Prompt 5 baseline. Stage 4 Manage journey sends an allowance mutation directly; the card has no historical preview or offline shell. PRD §6 requires read-only exploration, explicit apply and a timestamped saved assessment. | `web/main.tsx`, `web/Lifecycle.tsx`, `app/http.ts` | Baseline 51/51. Scoped worktree uncommitted. | Add preview and exercise the passenger flows in Chrome. |
| 009 / 2026-12-18 | Prompt 5. Replaced direct walking edits with historical preview and explicit apply, added manual correction, timeline, fallback handoffs, optional local reuse and offline shell. | `app/preview.ts`, `app/http.ts`, `app/journey.ts`, `app/lifecycle.ts`, `local/server.ts`, `ops/offline-shell.mjs`, `web/`, `tests/lifecycle.test.ts`, `package.json` | 53/53 tests. Chrome compared the whole stored trip across preview, then observed preference v2 on apply. | See Stage 5 walkthrough for owner/session and offline semantics. |
| 010 / 2026-12-18 | Prompt 5 verification. Kept the decorative Explore arrow out of its accessible name, focused the mounted preview before slider interaction, and waited for the apply acknowledgement before simulating disconnection. Added a reachable official seat enquiry after a direct IRCTC homepage protocol failure. | `scripts/passenger-browser.mjs`, `scripts/browser.mjs`, `scripts/lifecycle-browser.mjs`, `evidence/05/` | Both Chrome viewports, existing sample/lifecycle regressions, replay, package and SAM lint passed. | Prompt 6 independent audit. Carry the live booking-link recheck and Stage 3 external delivery evidence forward. |
| 011 / 2026-12-18 | Prompt 6 independent expectations recorded before execution. Reproduced a reserved B being offered as a new backup after switching to C, and an overnight 00:03 departure displayed only with the previous operating date. PRD §3 requires an eligible alternative, §6 requires an actionable dated handoff. | `evidence/06/expectations.md`, `tests/lifecycle.test.ts`, `domain/decision.ts`, `web/Assessment.tsx` | Pre-fix scoped API regression returned B instead of D. Rendering the midnight fixture returned only 2026-12-18 for a 2026-12-19 departure. | Fix and rerun affected and existing gates. |
| 012 / 2026-12-18 | Prompt 6 corrected the switched-service shortlist and cross-midnight handoff; added targeted API and production-component regressions. | `domain/decision.ts`, `web/Assessment.tsx`, `tests/lifecycle.test.ts`, `tests/overnight-card.test.ts` | 55/55 tests, 26/26 existing replay, scheduled and manual Chrome plus mobile/desktop edge gate. SAM local lint and package PASS. | External delivery remains blocked. |
| 013 / 2026-12-18 | Prompt 6 added independent scorecard, equivalent frozen five-traveller materials and blank sheet, acceptance results and future pilot protocol. Browser runners accept separate QA URL/evidence location. | `scripts/scorecard.ts`, `scripts/study-materials.mjs`, browser scripts, `package.json`, `evidence/06/` | Clean install reproduced the scorecard. Two case packs opened in Chrome. No recruitment or human measurements. | Prompt 7 local packaging; future owners supply AWS/inbox, human and partner evidence separately. |

Source fingerprints for entry 001 use SHA-256.

```text
a4862c718c07a2816569f1ebc0845fb30e6a6436382ec3ed8df68e9cbcf9ea42  Fog-Mode-PRD.md
292c5e7a74f125e5ac2da0691ab5db6ab8ab8a69eb95a210ddf95c065f5bfa44  Fog-Mode-Codex-Prompts.md
```
