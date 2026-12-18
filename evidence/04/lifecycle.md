# Stage 4 · Journey lifecycle and delivery

**Local gate PASS.** The lifecycle suite calls the passenger router, timer, evaluator, conditional store writes and delivery worker used by the app. Tests use a separate SQLite database per case. In the close-with-pending case, the test holds dispatch until after the passenger closes their trip, then releases work for both passengers. No live inbox access is needed.

## Reproduce

Run from the project root using the runtime in `.nvmrc`. On this Mac:

```sh
export PATH=/private/tmp/node-v24.14.0-darwin-arm64/bin:$PATH
npm test
node --test --test-name-pattern='two sessions: close A' dist/tests/lifecycle.test.js
npm run replay --silent
npm run package:aws
```

The full local run passed 51/51 tests including the 34 Stage 2 regressions. The independent replay matched all 26 comparisons and the saved output byte-for-byte. See `tests.txt` in this directory. With the local server on port 4173 and Chrome installed, `node scripts/lifecycle-browser.mjs` reproduced station correction, manual creation, a 17–23-minute allowance, switching to C and back to B, closure and an explicit unknown outcome surviving reload. The original Chrome sample walkthrough (`node scripts/browser.mjs`) also passed on the final build with versions 1 → 2 → 2 → 3.

| Gate | Observation |
|---|---|
| Concurrent deliveries of A2 | Two writers against one revision produced one actionable warning and one outbox key. Two competing workers published once on the unambiguous path. |
| Late input and silent feed | B-late was retained after recovery. B2 remained current at v3. Nine minutes after A2 the card was still v3. At ten minutes the timer produced v4, “Verify the named train”, with identical observation history. |
| Pending alert during closure | Closing A superseded its queued warning. Subsequent feed/timer and worker operations left its terminal decision unchanged. B independently delivered v2 and v3. A stale pre-close conditional put failed. |
| Lease expiry and failure | A known rejection returned the same key to pending with a five-second backoff. Ambiguous acceptance held the 60-second lease. Retrying after expiry could produce two provider receipts for one logical key. A delayed old worker could not replace its successor's receipt. |
| Changing target or backup | Switching to C evaluated C with timetable-only evidence. Fresh confirmation on a selected backup keeps monitoring that backup. Returning to B used its latest report. Cancellation of named backup C promoted D and superseded the unsent C warning. A changed departure minute replaced an alert, while a refreshed report at the same departure minute stayed quiet. |
| Session and consent | The unauthorised read and foreign-trip mutations failed. Opt-out superseded pending work. A final consent/version check after worker preflight suppressed a send. A provider call already in flight could still succeed after closure. Its acceptance could be recorded without reopening the trip. |
| Outcomes and exposure | Rendering, publishing, switching, ending and confirming boarding leave the voluntary outcome unset. A reported unknown is distinct from silence. Outcome retries with the same report are idempotent. A conflicting later report is rejected. |
| Work bound | With seventeen active test trips, one scheduler pass processed sixteen and the next reached the seventeenth. |

## Client contract

Send JSON with `X-Fog-Client: fog-card` on POST. The browser manages the HttpOnly session cookie. Trip IDs are public references. The same routes run behind the local HTTP server and the API Gateway Lambda. Control and feedback requests carry the card’s `tripId` (use `card.id`) and `run`. Routine GET polling returns the current owner's card.

| Endpoint | JSON fields in addition to tripId/run | Effect |
|---|---|---|
| POST /api/trips | Creation has its own body, shown below | Resolve dated calls, exact station and destination from the synthetic catalogue. Return the assessment before monitoring or enrollment. |
| POST /api/sample, /api/start, /api/enroll | Existing Stage 3 empty body | Create/open the sample, begin its scheduled monitoring, or opt into future changed recommendations. |
| GET /api/card | No body | Return the owning trip's current decision, selected and booked services, walking preference version, phase and voluntary outcome. |
| POST /api/allowance | `extraMinutes`, `preferenceVersion` | Apply nonnegative whole extra minutes using the observed preference revision. A duplicate setting is idempotent. A stale conflicting write returns 409. |
| POST /api/monitor | `service: {train,serviceDate}`, `version` | Switch to the currently offered backup or booked original. A changed offer or obsolete version returns 409. |
| POST /api/unenroll | None | Revoke consent and supersede outstanding sends. Subsequent enrollment applies to future changes. |
| POST /api/board or /api/end | None | Close monitoring, revoke consent and invalidate queued sends in one conditional write. The terminal assessment is recorded once. |
| POST /api/exposure | `version` | Acknowledge a rendered decision once per run/version. The server records acknowledgement time. Reading a response or publishing email does not establish that the passenger saw it. |
| POST /api/outcome | `value`, optional `durationBand` | After closure: original-boarded, backup-boarded, other or unknown. Optional bands: under-12, 12-18, over-18 minutes. Record the passenger as source. |

Example manual creation body:

```json
{"inbound":{"train":"A","serviceDate":"2026-12-18"},"onward":{"train":"B","serviceDate":"2026-12-18"},"destination":"DEMO-EAST"}
```

The manual catalogue offers NDLS departures B, C and D. Entering E reproduces a 422 station_mismatch (NDLS vs DLI). Wrong operating dates return 422 unsupported_service, and a wrong destination returns 422 destination_mismatch. Invalid fields/values return 400. An invalid session returns 401, a foreign trip reference 403, and an obsolete run or terminal-state conflict 409. Time injection and reset have no passenger route. The existing operator reset explicitly creates a new demo run and replaces its run-scoped history, consent and feedback. Operator trace can be captured before a reset when retaining that demo run’s evidence is required.

**Delivery boundary.** The outbox counts attempts and stores the last claim time, failure classification, recovered leases and accepted publication when available. A transport error can leave SNS acceptance unknown. The worker rechecks the lease, consent, owner run's decision and terminal state before publishing. Once a provider call starts, closure cannot recall it. The tests inject both definitive rejection and a lost acknowledgement. Real AWS invocation, DynamoDB execution, SNS acceptance and received email remain blocked on the Stage 3 environment and recipient requirements.
