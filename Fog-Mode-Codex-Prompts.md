# Fog Mode | Codex build prompts

## Start here

Put this file, `CONTEXT.md`, and `Fog-Mode-PRD.md` together in the repository where you want to build Fog Mode. Open that repository in Codex. Paste **Prompt 1 only**. After each stage, inspect its evidence and try the check printed beneath the prompt. Then paste the next prompt. Each block also works in a fresh session with the same repository. If a stage is interrupted, paste the same prompt again.

| Prompt | Deliverable you can inspect |
|---|---|
| 1. Context | A repository-specific handoff and a map from requirements to checks |
| 2. Decision engine | A replayable, independently testable answer to “Can I make it?” |
| 3. First working journey | A real AWS event changes the passenger card and delivers an alert |
| 4. Reliability and lifecycle | Correct behaviour when updates race, a journey changes, or a passenger stops monitoring |
| 5. Passenger experience | A phone interface that explains a decision and lets a passenger explore it |
| 6. Validation | Independent correctness results and a fair comparison with the present workflow |
| 7. Release | Reproducible build, demo evidence and submission materials |

**Gate convention.** If a check fails, repair that stage and repeat its check. A missing AWS credential, inbox confirmation or human participant can leave one evidence track blocked. Continue work whose prerequisites passed. Keep the missing evidence visible through release. You can use the correction prompt at the end whenever output diverges.

## Prompt 1 · Establish context before implementation

```text
Act as the principal engineer taking ownership of an existing product brief. Establish a context that a second engineer or AI can use without the chat transcript. Deliver the context and acceptance map in this stage. Leave feature implementation to Prompt 2.

Read Fog-Mode-PRD.md, the supplied CONTEXT.md, applicable repository instructions and this pack. Locate moved files if necessary. Inspect the actual working directory, repository status, existing code, package manifests, lockfiles, tests and infrastructure. Preserve user changes. Work from observed facts and identify exactly what already exists.

Populate the repository-root CONTEXT.md from the supplied seed. If the repository already has a maintained context, merge the useful fields and retain its history. Record actual paths, revision or uncommitted state, runnable commands, existing implementation, chosen toolchain, open dependencies, and the next stage. Where this is a greenfield build, select one lean stack and explain the choice. A reasonable default is TypeScript for the web client and Lambda, a small React UI, and AWS SAM for infrastructure. Pin a supported runtime, respect existing conventions, and record the choice once. Verify plausible commands before marking them runnable.

Map each PRD release gate to an observable check, a numbered prompt and an evidence location. Record one reproducible written scenario for the 18:32 inbound, 18:40 onward and 19:00 recovery. Record what must be true before the first warning, including notification opt-in and a previous comfortable decision. Mark NDLS, the synthetic timetable, 12–18-minute walking range and ten-minute freshness assumption explicitly. Separate future buyer and data hypotheses from weekend requirements.

Add a concise operating contract to CONTEXT.md if missing: each later stage reads this file, checks the current diff, records every coherent development and correction with evidence, and updates the next action before handoff. Keep PRD revisions or direct user changes traceable. If existing code contradicts the brief, name the behaviour, reproduction and requirement before editing that module.

Gate: verify every referenced input path resolves and every PRD release gate has an owner and check. Mark Stage 1 from the evidence. Return the stack decision, the path to the updated context, any material conflict, and the exact first check for Stage 2. Stop at this boundary.
```

**Your check:** Open the context in a fresh session. From that file alone, you should be able to find the PRD, distinguish existing code from proposed code, and name the first scenario to implement.

## Prompt 2 · Implement time, evidence and the connection decision

```text
Act as a rail journey decision engineer and time-series data modeller. Read repository instructions, CONTEXT.md and the referenced PRD. Reconcile the Stage 1 checkpoint with the current tree. Implement the domain core and its executable scenario fixtures. Own the rules here so every later client calls the same evaluator.

Model a dated service, station call, observation with source time and ingestion time, scheduled/predicted/confirmed status, passenger transfer allowance, service change, and versioned decision. Keep synthetic inputs visibly attributable. Represent full instants, rail service date and Asia/Kolkata display time. Keep platform unknown distinct from a known platform. Define deterministic ordering for ties and corrections; persist late events for replay without rolling the current projection backwards. Use an injected clock. Reconstruct a past view using only observations ingested by that instant.

Implement one decision function with explicit inputs and a structured result containing the action, reason, minute gap, allowance, per-leg source and age, uncertainty, and backup or reason none is known. Apply the PRD precedence for completed trips, confirmed changes, unknown boarding, missing/stale evidence, and then the gap. Treat equality at either walking bound as tight. Choose and record the exact freshness boundary for the demo and test just before, at, and after it. Handle physically impossible or missing values without inventing confidence.

Rank backup services using station code, destination, operating date, actual service status, time to board using the upper allowance for that candidate, and evidence freshness. Document the tie-break. Exclude departed or cancelled services and the original service itself. Differentiate a verified service from a timetable-only candidate, and show seat availability as unknown when appropriate.

Build a small hand-authored fixture with explicit expected outputs. At minimum exercise: the 8-minute available gap (4–10 minutes short of the estimated transfer allowance); 12- and 18-minute boundary cases; 28-minute recovery; extra walking time; unknown platform; one stale leg; missing evidence; cancellation overriding an old estimate; departure with unknown boarding; duplicate and out-of-order observations; different Delhi terminals; a valid post-midnight backup; no usable backup. Independently write expected results rather than generating the oracle with the evaluator.

Gate: run the domain checks and print one replay command showing the inputs, expected and actual actions, and any mismatch. Verify the same fixture and clock always give the same decisions. Update CONTEXT.md with schema paths, state rules, assumptions, exact checks, results and next step. Leave cloud deployment and presentation for later stages.
```

**Your check:** Run the recorded replay. Change only Train B’s departure from 18:40 to 19:00 with both observations fresh. The same passenger should move from preparing a backup to keeping the original plan.

## Prompt 3 · Deliver the thinnest complete AWS journey

```text
Act as the AWS engineer responsible for a passenger receiving a correct alert. Read CONTEXT.md, the PRD, repository instructions and Stage 2's executable fixtures. Reuse the verified evaluator. Build the first working vertical slice before investing in extra screens.

Implement one-tap sample creation, one minimal passenger card, and a replay that starts comfortable, becomes unlikely at 18:32/18:40, repeats the event, and recovers at 18:32/19:00. Use a coherent simulated clock with visibly dated events, including fresh observations for both legs on recovery. Show “Demo journey”, the action, both times, evidence ages and the 19:25 backup in the threatened state.

Provide a local, reproducible entry point plus infrastructure as code. Wire web client → API Gateway → Lambda; EventBridge Scheduler → observation/freshness processing → the same evaluator; DynamoDB → stored decision and pending alert; alert worker → SNS → one confirmed demo email subscriber. Define how the browser receives refreshed decisions. Implement atomic decision/outbox writes, an event identity and conditional version updates now so later reliability work exercises the real design. Use a scoped, private test recipient and keep alert enrollment separate from simply opening a sample. Keep credentials and addresses out of source and logs. Scope IAM permissions and schedule lifetime to the demo. Give the operator a repeatable reset for one journey and a way to pause scheduling.

Inspect available configuration without exposing secrets. Deploy to an authorised, identified demo account/region and send to the designated test inbox when those details and permissions exist. If missing, finish local implementation, validate the infrastructure template, and record the precise outstanding cloud or inbox check. A successful SNS publish and a received email are separate observations. Record correlation IDs or redacted evidence for the scheduled invocation, DynamoDB decision version, card version, publication and receipt. Retain the real delivery caveat for ambiguous SNS retries.

Gate: exercise the normal UI entry point and the scheduled source. Show one warning decision through the pipeline, no new warning for the repeated event, and a recovery decision when Train B is delayed. Prove local, AWS and inbox tracks separately. Record commands, resource ownership, passed/blocked checks and the cheapest route to complete any missing evidence in CONTEXT.md. Return a browser entry point and a short operator walkthrough.
```

**Your check:** Watch the card and inspect the matching notification. Its recommendation and decision version should agree with the stored change. A mock inbox proves the local path only.

## Prompt 4 · Complete the journey lifecycle and delivery reliability

```text
Act as the distributed-systems owner for trip state, passenger consent and recovery. Read CONTEXT.md, the PRD, repository instructions and the actual Stage 3 handlers. Start from the working path. Implement the remaining API and lifecycle behaviour and exercise failure cases on the same code paths used by the app.

Support entering two dated services and a destination, deriving and validating the shared station, updating the walking allowance, monitoring the original or a chosen backup, confirming boarding, ending a journey and optionally recording original boarded / backup boarded / other / unknown. Switching monitoring updates which dated service is evaluated and invalidates obsolete pending alerts. Make completion terminal. Expiry must trigger a new assessment even when no feed event arrives. Index active trips by affected service or bound the demo workload explicitly. Keep identities pseudonymous and contact configuration out of analytics. Bind reads, mutations and outcomes to the owning trip/session. Isolate demo reset, time controls and scheduling from ordinary passenger endpoints.

Check retry and concurrent-update behaviour: duplicate inputs, two workers on one change, an old event arriving after recovery, an expired worker lease, a publish failure before acceptance, an ambiguous publish result, and completion while an alert is pending. Separate refreshing displayed evidence from changing an actionable decision. Coalesce equivalent warnings. When the named backup changes materially, update the card and document the alert policy. Sequence and condition writes so an older worker cannot overwrite a newer current decision. Record attempts, suppress superseded pending deliveries, and explain the small race if an email is already in flight.

Keep historical decisions and exposure separate from inferred outcomes. A published alert does not prove it was seen. A passenger selecting a backup does not prove the original was missed. Record voluntary outcomes and unknowns explicitly. Provide API examples or contract tests for the web client, including clear error responses for invalid stations and unsupported journeys.

Gate: demonstrate a concurrent duplicate yields one logical warning, late input cannot undo recovery, a stale timer works without a new train observation, closing a trip suppresses future decisions/alerts, and one session cannot mutate another session's trip. Run lifecycle and Stage 2 regression checks. Update CONTEXT.md with actual semantics, checks and unresolved external delivery evidence.
```

**Your check:** Close a trip with an alert still pending, then replay an update. The worker should skip any unsent alert for that trip. A separate passenger’s trip should continue normally.

## Prompt 5 · Build the passenger interface and safe exploration

```text
Act as a mobile product designer and accessibility engineer working directly in the app. Read CONTEXT.md, the PRD, repository instructions and the current API examples. Use the working backend and its decision object throughout. Keep the initial assessment visible before asking about notifications.

Complete the one-tap sample and manual two-service flows. Offer correction when the station codes differ. Put the recommended action first, then available minutes versus transfer allowance, both observations with their ages, and a backup or verification handoff. Show destination, service date, evidence freshness, seat status and how to check availability on the backup detail. Use documented official enquiry/booking destinations, verifying them before release. Preserve the passenger's existing reservation and clearly distinguish checking a backup from switching monitoring.

Build the two-train timeline, “Why this changed” detail, an accessible slider for extra walking time and a time scrubber for observations known by the selected instant. Preview is a read-only calculation using the real engine or its read-only endpoint. Only explicit “Use this allowance” changes live preferences. Give preview a persistent label and a single action back to current status. Allow optional end-of-trip feedback and optional reuse of a chosen allowance on the next journey. Keep trip access and analytics separate.

Handle loading, invalid input, missing/stale data, confirmed cancellation, departed/boarding unknown, restored connections, empty fallback results and offline use. Cache the last assessment appropriately for the same session; when disconnected, show saved time and update its age honestly. Check text contrast, keyboard and touch operation, focus on state changes, reduced motion and labels that work without colour. Avoid interrupting screen reader or keyboard users on each polling update.

Gate: exercise normal and edge paths in a real browser at a narrow phone width and desktop width. Capture representative screens and automated or observed interaction evidence. Verify preview leaves the live decision, preference version and alert count unchanged, while explicit apply updates the live trip. Check that a stale cached card is identifiable after reload offline. If a browser check is unavailable, record precisely what was tested and what remains. Update CONTEXT.md with results, evidence paths and the next action.
```

**Your check:** Open the sample on a phone-sized screen. Without opening the explanation, you should be able to name the action and the reason. Drag the slider, replay the past, then return to current status. Your registered journey should be unchanged.

## Prompt 6 · Audit correctness and measure passenger value

```text
Act as an independent QA lead and decision scientist. Read CONTEXT.md, the acceptance map, the PRD and the system's actual public entry points. Set expectations from the requirements before inspecting implementation outputs. Look for a plausible wrong passenger decision that unit tests could miss.

Run the recorded build, domain, API, browser and replay checks where available. Exercise one complete journey from manual entry through outcome. Check false reassurance, premature backup warnings, paired delays, stale and missing data, boundary gaps, duplicates, delayed ingestion, cancellation, midnight, station mismatch, backup eligibility and switching, unknown boarding, offline recovery and zero preview side effects. Add narrowly targeted regression coverage for genuine gaps. Fix reproducible defects within the PRD and rerun the affected gate plus existing regressions. Document residual risks.

Create a small replay scorecard against pre-labelled scenarios. Define the unit (for example one decision point per scenario), which labels count as a warning, and how ties, unknowns and repeated events are handled. Report counts with denominators for false warnings, missed warnings and unknowns. For lead time, define the action deadline in the fixture and subtract the first relevant warning time. Mark cases without a valid deadline or warning separately. Include scenario IDs and reproducible commands. These are fixture results.

Prepare a five-traveller counterbalanced test comparing Fog Mode with manual two-screen status checking and backup lookup. Create equivalent synthetic cases so both workflows get the same facts, independent expected answers, alternating order, a short task script and a blank results sheet. Capture correctness, elapsed time, lookups, misunderstanding of cancellation, and individual paired results. Summarise actual observations with counts and medians if supplied. Preserve unknowns. Do not recruit, contact participants or fabricate human responses. If observations are unavailable, hand off the ready-to-run test and mark the human evidence pending.

Map the remaining business hypotheses to evidence: held-out transfer outcomes versus a fixed-allowance baseline, and a consenting partner pilot measuring support contacts per 1,000 eligible trips, error guardrails, cost and paid conversion. Keep these as future validation. Do not ship a billing dashboard, invent pricing evidence or claim a 10× improvement from fixtures.

Gate: every acceptance item has a result, environment and evidence pointer or a concrete blocker. A clean run should reproduce the replay scorecard. Record findings, fixes and distinct local/cloud/inbox/human statuses in CONTEXT.md. Return the most consequential defect found or risk remaining and the release decision it affects.
```

**Your check:** Pick one false-warning or correctly suppressed-warning case from the scorecard. You should be able to reproduce it from the named inputs. Human measurements should only appear when someone actually completed a task.

## Prompt 7 · Prepare the release and judge-facing evidence

```text
Act as the release engineer and technical demo producer. Read CONTEXT.md, the PRD, repository instructions and Stage 6 evidence. Finish the authorised build, packaging and verification work. Preserve any user changes and keep public-facing material free of personal data and credentials.

Reproduce setup from a clean temporary checkout or equivalent isolated copy including the intended changes. Verify dependency installation, build, tests, sample startup, replay reset, template validation and deployed smoke test where authorised. Document exact commands, required configuration, demo region selection, how to pause the schedule, and scoped cleanup for resources owned by this stack. Verify cleanup guidance separately from the live stack needed for judging. Restore or retest the main demonstration after any staging changes. Use signed-out browser checks for provided public artefact links when possible.

Prepare a short README and submission write-up grounded in the actual build: passenger, decision, why winter matters, what ran on AWS, simulated inputs, measured results or outstanding validation, tools used and required source/licence credits. Verify the organiser's current submission instructions from the PRD's official links. Prepare a timed storyboard and narration under three minutes with exact replay actions. Show the risky transfer, reachable backup, duplicate suppression or recovery, and the correlated AWS invocation, persisted decision and real received notification. If recording facilities and evidence are available, produce the local demo video, check duration and play it through. Otherwise deliver the complete recording kit with the specific missing shot or action identified.

Revisit earlier cloud/inbox blockers if the necessary access has arrived. Redact evidence without obscuring the correlation that makes the demo credible. Keep local execution, actual AWS execution, provider acceptance, inbox receipt and human testing individually reported. No claim of live rail data, guaranteed seats, measured market impact or confirmed savings without direct evidence.

Gate: compare each deliverable with the PRD's release gates. Record release status, exact evidence paths and remaining owner actions in CONTEXT.md. Distinguish ready to demonstrate, ready to submit, and externally submitted. Prepare public-repository and video-upload steps; perform external publication or submission only when the user has authorised it. Return the build/run commands, links to the release materials and the one highest-priority remaining action, if any.
```

**Your check:** A teammate should be able to run the sample from the README and trace one alert from the incoming event to the passenger’s inbox. Check the actual video length and links before submitting.

## Correction or handoff · Use only when needed

```text
Resume Fog Mode at the active stage in CONTEXT.md. Read the latest user correction, applicable repository instructions, PRD, decision log, last known passing evidence and current diff. Reproduce the discrepancy at the passenger or operator entry point. State the expected result, actual result, affected requirement and smallest responsible layer. If this is a new product decision, record what it supersedes and update the dependent acceptance case.

Repair the cause while preserving unrelated work. Add or adjust the narrow regression check that would have caught it. Rerun the owning stage gate and downstream checks that depend on the change. Append a correction entry to CONTEXT.md with paths, commands, results and remaining uncertainties. Mark invalidated evidence stale until rechecked. Finish with the exact numbered prompt and checkpoint to resume. If the recorded implementation already satisfies the request, provide its reproduction and evidence.
```
