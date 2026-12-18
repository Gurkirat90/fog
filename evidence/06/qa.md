# Independent QA and release decision · 18 December 2026

**Local synthetic demo accepted for Stage 7 packaging. Hold an AWS-backed release claim, passenger speed-up claim and commercial expansion.** The independent oracle is in [expectations](expectations.md). PRD and prompt pack fingerprints match the Stage 1 inputs. The project is uncommitted in the enclosing Git tree.

## Defects reproduced and corrected

1. **Reserved service reappeared as a new backup.** Create a dated A/B trip, start, receive A2 and switch monitoring to C. At 18:14 supply fresh forecasts A 19:17, C 19:25, B 19:40. C has an 8-minute gap. B already belongs to the passenger, and the next eligible unbooked candidate D leaves at 19:45. The pre-fix public card returned B in the backup field, which leads into availability and booking. The targeted API test failed with actual B, expected D. The shared ranker now excludes the booked dated identity as well as both monitored legs. The passenger can still choose **Monitor original** and get B’s 23-minute comfortable assessment. D remains scheduled to verify with seats unknown. This test covers a second disruption after a successful switch.
2. **Overnight boarding date ambiguous.** The independent midnight case selects a service originating 18 December that calls at NDLS at 00:03 on 19 December. Rendering the old card produced “Check the 00:03 service”, “Service date 2026-12-18”, and “Reachable from 00:03 IST”; the passenger never saw 19 December. The card now dates an overnight departure in the headline, names the backup train and separates its origin operating date from full local departure and earliest boarding in the detail. The user can enter the correct date at the seat enquiry. The regression renders the production component against the genuine decision.

## Release and supporting acceptance map

| Item | Result and environment | Evidence or blocker |
|---|---|---|
| G1 passenger journey | PASS locally. Chrome phone and desktop, initial assessment before consent, warning, reason and reachable scheduled C. Manual journey corrected DLI, switched to C, returned to B, closed, recorded voluntary unknown and reloaded. | [Scheduled card readings](sample-browser.json), [manual browser result](manual-browser.txt), [viewport assertions](passenger-browser.json) |
| G2 replay | PASS, Node 24.14.0 / SQLite. 26/26 recorded comparisons; byte-identical to Stage 2. Fresh/restored pair, inclusive bounds, stale and empty shortlist all agree. | [Stage 2 reference](../02/replay.txt), [Stage 6 independent scorecard](replay-scorecard.md) |
| G3 visible AWS and inbox | Local scheduler, matching SQLite decisions/outbox and simulated publications/receipt PASS. Package and SAM lint PASS. AWS, SNS provider acceptance, real email receipt and sub-three-minute recording BLOCKED/PENDING. | [Local correlated trace](sample-trace.json), [exact separate AWS and inbox collection procedure](../03/alert-trace.md). No authorised target account/region, credentials or designated confirmed inbox supplied. Stage 7 owns recording. |
| G4 measurement | Fixture PASS. Human PENDING, 0/5 observed and 0 completed pairs. | [Scorecard](replay-scorecard.md), [counterbalanced task and blank sheet](traveller-study.md). No observations supplied. |
| G5 expansion | Protocol READY. Partner and held-out validation PENDING. | [Future validation](partner-validation.md). No consenting partner, labelled field cohort, verified cost or paid contract. |
| A domain | PASS. Node public evaluator, hand-authored oracle and persistent replay. Tested just below, at and above expiry, both walking ties, additional time, uncertain platform, cancelled/departed/stale/wrong-station and unreachable backups, post-midnight inclusive reachability and empty result. | [Tests](tests.txt), [scenario inputs and expected values](../../fixtures/scenarios.ts), [overnight card regression](../../tests/overnight-card.test.ts) |
| B delivery | Local PASS via real scheduler source, atomic stored decision and pending delivery, duplicate event and paired-delay recovery. External tracks blocked as under G3. | [Trace](sample-trace.json), [worker concurrency tests](../../tests/slice.test.ts) |
| C lifecycle | PASS. Shared route and SQLite transaction path: duplicate workers, late ingestion after recovery, silent timer, strict ownership, lease expiry, known and ambiguous publish failure, completion with pending alert and second session continuing. | [Tests and counts](tests.txt), [target-switch regression](../../tests/lifecycle.test.ts), [manual browser](manual-browser.txt) |
| D passenger interaction | PASS. Chrome 390 × 844 touch emulation and 1280 × 900, production UI. Stale saved card identified after offline reload, restored online, missing evidence and unknown boarding handled, stored row unchanged across both preview sliders. Explicit apply advances preference alone when action remains equivalent. | [Viewport assertions](passenger-browser.json), [operating walkthrough/screens](../05/judge-walkthrough.md) |
| E validation | Fixture reproduction PASS, human execution pending. Independent labels include paired delays that should suppress premature warnings. Missing labels and deadlines stay explicit. | [Prelabels](expectations.md), [case-level measurements](replay-scorecard.md), [study protocol](traveller-study.md) |
| F reproduction | Fresh lockfile install and scorecard comparison checked for Stage 6. Full Stage 7 release package, recording, scoped cloud smoke and external submission remain pending. | Commands below. AWS prerequisites under G3. Event-specific organiser instructions and a release recording are outstanding per CONTEXT. |

## Reproduce

From the project root on Node 24.14.0 with npm and Google Chrome:

```sh
npm run package:aws
npm test
npm run replay --silent | cmp - evidence/02/replay.txt
npm run scorecard --silent | cmp - evidence/06/replay-scorecard.md
node --test --test-name-pattern='after a switch' dist/tests/lifecycle.test.js
node --test dist/tests/overnight-card.test.js
node scripts/passenger-browser.mjs
```

The passenger gate starts its own temporary server. Set `FOG_EVIDENCE_DIR` to an existing scratch directory to retain previous screenshots. For the two normal-clock browser regressions, start `npm start` in one terminal, then run `node scripts/browser.mjs` and `node scripts/lifecycle-browser.mjs` in another. The audit used a newly launched backend and separate SQLite file on an ephemeral loopback port, selected through `FOG_DB`, `PORT=0` and `FOG_URL`. The browser and operator trace use the same sample trip ID. The trace also records later timer-only verification decisions once predictions expire.

On this host the SAM check was `__SAM_CLI_APP_DIR=/private/tmp/fog-sam-meta SAM_CLI_TELEMETRY=0 AWS_EC2_METADATA_DISABLED=true /private/tmp/fog-stage3-tools/bin/sam validate --lint --region us-east-1 --template-file template.yaml`. The region selects a validation schema. No cloud resources were deployed.

**Clean-run result.** Copied the source directories, manifest, lockfile and compiler configuration into an empty temporary directory with no dist, build, database or node_modules. On the pinned runtime, `npm ci --offline --cache /private/tmp/fog-mode-npm --no-audit --no-fund` installed 57 packages. `npm run scorecard --silent` rebuilt from source. Its output and a second workspace run both matched the saved Markdown byte for byte (SHA-256 `23a3e7a8f008f465b389633a4fff0a262b27d19b5336413a5bead374b6264370`). On another machine use normal registry-backed `npm ci`. [Study-material smoke](study-smoke.txt) separately verified the two Fog recommendations and navigation through both manual workflows.

## Residual risk

A standard email publish can be accepted before its acknowledgement is lost, and a message already in flight can arrive after closure or recovery. The transaction and outbox prevent duplicate logical decisions; a real receipt and its timing still require an authorised cloud run. The application uses synthetic status, illustrative walking ranges and unknown seats. The scorecard exercises a small designed set with correlated points, so its rates cannot estimate real missed connections. The study is frozen, counterbalanced and unexecuted. Human screen-reader and physical-device checks are pending. Stage 5 recorded a successful official seat enquiry and booking guide, and a protocol error at the direct IRCTC homepage; recheck from the release network.
