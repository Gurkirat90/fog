# Fog Mode

Fog Mode helps a passenger decide whether to keep an onward train reservation, prepare a backup, or verify an uncertain report. It compares **both trains** at New Delhi (NDLS) with the time the passenger needs to change platforms. A delay to the onward train can restore a connection that looked impossible a minute earlier.

The app ships with a **dated, synthetic winter timetable**. You can run the complete passenger journey, scheduler and simulated alert inbox locally without an AWS account, an email address or a PNR.

## Run it locally

From the repository root, use **Node.js 24.14.0** (also pinned in `.nvmrc`). If you already use nvm, `nvm install && nvm use` selects it.

```sh
npm ci
npm start
```

Open [the local passenger card](http://127.0.0.1:4173/) and choose **Try a sample journey**. Keep the terminal running. The default server binds to loopback and stores local journeys in `.demo/journeys.sqlite`. Stop it with Ctrl+C. A different port can be selected with `PORT=4174 npm start`.

## Watch one connection change

Choose **Start replay**. To inspect matching notifications, enable **local test inbox alerts** first. The initial assessment is already visible when the passenger makes that choice. Each tick advances the demo by one simulated minute, roughly every eight real seconds locally. All times below are **18 December 2026, Asia/Kolkata**.

| Demo clock | Inbound A / onward B | What the passenger sees |
|---|---|---|
| 18:10 | 18:12 / 18:40 | **Keep the original plan.** The 28-minute gap exceeds the estimated 12–18 minute walk. |
| 18:11 | 18:32 / 18:40 | **Prepare the backup now.** Eight minutes leaves a 4–10 minute shortfall. C at **19:25** is a reachable timetable option to check. Seats are unknown and the original reservation stays held. |
| 18:12 | 18:32 / 18:40 | The same update arrives again. The card stays at decision v2 and the worker has one logical warning. |
| 18:13 | 18:32 / 19:00 | **Keep the original plan.** B’s delay restores a 28-minute connection and the decision advances to v3. |

The clock continues after recovery. A prediction reaching **10 minutes old** requires verification, even if no fresh train report arrives.

<details>
<summary>See the warning on a phone-sized screen</summary>

![Phone card showing Prepare the backup now, an eight-minute gap and the 19:25 alternative](evidence/05/phone-warning.png)

</details>

## Passenger and operator manual

- **Enter your own demo pair.** In a fresh session choose **Enter dated services**. Use A and B, both dated `2026-12-18`, destination `DEMO-EAST`. Try E as the onward train to see the NDLS/DLI terminal mismatch and correction.
- **Check a backup.** Open **Backup details** for the train, station, destination, operating date, local departure, earliest feasible boarding and seat enquiry. **Monitor backup** changes the service being evaluated. Fog Mode never books or cancels a ticket.
- **Replay the past.** After recovery, choose **Explore time and walking allowance**. Set the report time to **18:11 IST** and add **5 minutes**. Preview shows the old eight-minute gap against a 17–23 minute walk. **Back to current status** leaves the live preference unchanged. **Use this allowance** explicitly saves it.
- **Finish.** **Manage journey → End monitoring** closes the trip. The passenger can optionally report what they boarded. A switch, a published notification and a voluntary outcome are recorded separately.
- **Inspect notifications.** Open **Journey reference** and copy the ID. In another terminal, replace `TRIP_ID` below. Trace shows stored decisions, deliveries and the local inbox. Reset starts a new run for just that trip and clears its consent. Pause and resume affect the local scheduler across all demo trips.

```sh
npm run operator -- trace TRIP_ID
npm run operator -- reset TRIP_ID
npm run operator -- pause
npm run operator -- resume
```

## Architecture

The TypeScript evaluator owns the recommendation. HTTP handlers, scheduled processing and historical preview all call the same rules. The browser polls the stored card about once per second.

```mermaid
flowchart TD
    Browser["React passenger card"] --> API["Local HTTP server or API Gateway + Lambda"]
    API --> Journey["Trip lifecycle and assessment"]
    Clock["Local timer or EventBridge Scheduler + Lambda"] --> Journey
    Journey --> Engine["Shared decision evaluator"]
    API --> Preview["Read-only historical preview"]
    Preview --> Engine
    Journey --> Store["SQLite or DynamoDB: trip, decision version and pending alert"]
    API --> Store
    Store --> Worker["Alert worker: claim, recheck consent and version"]
    Worker --> Local["Local test inbox"]
    Worker --> SNS["AWS SNS → confirmed private test email"]
```

| Component | Where to read | Responsibility |
|---|---|---|
| Decision engine | [domain/decision.ts](domain/decision.ts), [history](domain/history.ts) | Orders observations, checks freshness and confirmed changes, compares the gap to the walking range, ranks reachable dated alternatives. Both walking bounds are tight. |
| Journey and API | [app/](app/) | Owner-scoped sample/manual entry, preferences, monitoring target, completion, versioned decisions and pending alerts. Preview uses only observations ingested by the selected instant. |
| Passenger UI | [web/](web/) | Action card, two-train timeline, preview controls and same-session offline assessment with saved time and aged reports. |
| Local and cloud adapters | [local/](local/), [cloud/](cloud/), [SAM template](template.yaml) | Local SQLite/timer and cloud DynamoDB/Scheduler implement the same trip flow. A conditional write commits the decision and pending alert together. |
| Demo data and verification | [fixtures/](fixtures/), [tests/](tests/), [scripts/](scripts/) | Synthetic inputs, independently labelled scenarios, replay, browser checks and fixture scorecard. |

## Verify a change

| Command | What it checks |
|---|---|
| `npm test` | Compile and run domain, HTTP, lifecycle, delivery and overnight card tests. |
| `npm run replay --silent` | Print expected and actual decisions for the reference replay and edge cases. |
| `npm run scorecard --silent` | Reproduce the independent fixture scorecard, including denominators and simulated warning notice. |
| `node scripts/passenger-browser.mjs` | With Google Chrome installed and after `npm run build && npm run web`, run an isolated phone/desktop walkthrough including offline reload and preview isolation. |
| `npm run package:aws` | Build the Lambda bundle and static web assets for SAM. Deployment is a separate operation. |

**Verification status.** The Stage 6 local run passed 55 automated tests and 26 replay comparisons. The independent scorecard recorded 0/3 false warnings, 0/6 missed warnings and 3/12 unknown decisions on its designed cases. Human task times, real-world accuracy and commercial value remain unmeasured. The AWS template passed local validation. Scheduled cloud execution, SNS acceptance and real inbox receipt still need separate evidence. An email already in flight can arrive after recovery or duplicate after an ambiguous retry.

Read the [QA acceptance report](evidence/06/qa.md) for evidence, the [private AWS demo runbook](evidence/03/alert-trace.md) for deployment prerequisites and cleanup, and the [five-traveller protocol](evidence/06/traveller-study.md) for the pending human study. The [product brief](Fog-Mode-PRD.md) explains the requirements. [CONTEXT.md](CONTEXT.md) records implementation decisions, corrections and the next stage.
