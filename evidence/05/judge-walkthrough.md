# Stage 5 passenger walkthrough

**Local gate passed on 18 December 2026.** The two viewports ran the production React bundle in Chrome 159 through the shared HTTP handlers, SQLite and the domain evaluator. The isolated gate uses its own trip database and paused scheduler. It advances the production replay processor at known slots and feeds confirmed changes through the production observation processor. The regular eight-second scheduler was exercised separately by the Stage 3 browser regression.

## Try the card

1. From the project root on the pinned Node runtime, run `npm start` and open [Fog Mode](http://127.0.0.1:4173/). A fresh browser session offers **Try a sample journey**. The first card shows a 28-minute transfer and **Alerts off**.
2. Choose **Start replay**. At simulated 18:11, A arrives at 18:32 and B leaves at 18:40. The recommendation becomes **Prepare the backup now**. Expand **Why this changed** and **Backup details**. C leaves NDLS for DEMO-EAST at 19:25 on 18 December. The earliest feasible boarding time is 18:50. The service is timetable-only and seats are unknown. Opening the details or an external link keeps B under monitoring. Only **Monitor backup C** changes the target. The app cannot modify a reservation.
3. At 18:13, B moves to 19:00 and the card shows **Connection restored**. Open **Explore time and walking allowance**. Move **Reports known by** to 18:11 and **Extra walking minutes** to +5. The preview shows the earlier 8-minute gap, a 17–23 minute allowance and a 9–15 minute shortfall. **Back to current status** returns to the latest card. **Use this allowance** applies only the extra minutes to the current trip. The live scheduler can independently advance while exploring.
4. In a fresh session, open **Enter dated services**. Enter A and E, both dated 2026-12-18, destination DEMO-EAST. **Assess connection** explains the NDLS/DLI mismatch and focuses the onward field. Choose **Use Train B at NDLS**, then assess again. In **Manage journey**, **End monitoring** closes the trip. Optionally choose a duration band and tap an outcome, or open another sample and skip feedback. A remembered allowance can be tried in Explore on the next journey. A new journey starts with its own default.

## Reproduce the evidence

From the project root with Node 24.14.0 and Google Chrome installed:

```sh
npm run package:aws
npm test
npm run replay --silent | cmp - evidence/02/replay.txt
node scripts/passenger-browser.mjs
```

The final command starts a temporary loopback server, launches Chrome at 390 × 844 with touch and at 1280 × 900, asserts expected results and rewrites the four screenshots and browser report. It releases its temporary database and browser. The regular local server can keep running. With `npm start` on port 4173, `node scripts/browser.mjs` and `node scripts/lifecycle-browser.mjs` exercise the scheduled sample and manual monitoring switch respectively.

| Check | Observed result |
|---|---|
| Baseline and regressions | 53/53 automated domain, API and lifecycle tests. All 26 replay comparisons reproduced the saved Stage 2 output byte for byte. Both earlier Chrome scripts passed. AWS package built and SAM template passed local lint. |
| Warning and recovery | 18:10 comfortable v1, 18:11 warning v2, 18:12 repeat v2, 18:13 recovery v3. Timeline, ages and backup detail agreed with the stored decisions. |
| Read-only exploration | After recovery and the late input, the live trip had decision v3, preference v1 and two alert records. After both sliders and returning to current status, deep comparison of the entire SQLite journey row was equal, including revision, exposures and outbox. At 18:12 the late 18:39 forecast had not arrived and the evaluator returned B1. |
| Explicit apply and reuse | Applying +5 at recovery showed 28 min against 17–23 min. Preference became v2 and the outbox kept two entries. A new sample started at zero and offered +5 only after the passenger had opted to remember it. |
| Offline reload and reconnect | Chrome cut network access after the live apply was acknowledged. Advancing only the browser wall clock by 12 minutes, then reloading, produced **Stale saved assessment**, the saved IST timestamp, elapsed minutes and aged reports. Passenger mutations disappeared. A new tab had no saved card offline. Restoring the network fetched the owning session’s current card. |
| Edge states | A no-feed clock tick expired the forecasts. The card then handled confirmed departure with unknown boarding, “I’m still inbound”, confirmed cancellation, an empty shortlist despite a fresh inbound, and a missing time and platform. An official enquiry handoff was available for verification. |
| Accessibility | Touch opened the sample. Native sliders accepted Home and arrow keys and exposed minutes/IST to assistive technology. Focus returned to Explore on exit. Polling during preview preserved focus and live-region text. In reduced-motion mode the departure marker transition took zero seconds. Minimum measured foreground/background text contrast on the visible warning was 5.01:1. Neither tested viewport overflowed horizontally. A physical device and a human screen-reader session remain untested. |

[Machine-readable Chrome assertions](browser.json) · [Phone warning](phone-warning.png) · [Desktop backup detail](desktop-backup.png) · [Historical preview](desktop-preview.png) · [Offline reload](phone-offline.png)

## Official handoffs checked

- Chrome opened NTES from the app’s URL and followed the redirect to the mobile NTES landing page with HTTP 200. CRIS documents the running-status and schedule service. [NTES](https://enquiry.indianrail.gov.in/ntes/) · [CRIS service description](https://cris.org.in/loadpage?page=proNTES)
- Chrome opened the official accommodation availability form with HTTP 200. Its inputs include train number, date, source, destination, class and quota. No query for the synthetic service was submitted. [Indian Railways seat enquiry](https://www.indianrail.gov.in/enquiry/SEAT/SeatAvailability.html?locale=en)
- Chrome opened IRCTC’s official booking guide with HTTP 200. The guide links to the IRCTC homepage. Direct Chrome navigation to the homepage returned ERR_HTTP2_PROTOCOL_ERROR in this environment. The seat-enquiry form and booking guide are independently usable. Recheck the direct booking link from the release network. [IRCTC booking guide](https://contents.irctc.co.in/en/bookEticket.html) · [Booking homepage](https://www.irctc.co.in/)

AWS deployment, SNS acceptance and receipt by an enrolled real inbox carry forward under the independent Stage 3 gate. This walkthrough exercised the local passenger app.
