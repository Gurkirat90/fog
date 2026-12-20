#set page(paper: "a4", margin: (x: 20mm, y: 18mm), numbering: "1")
#set text(font: "Libertinus Serif", size: 11pt, lang: "en")
#set heading(numbering: none)
#show heading.where(level: 1): set text(size: 20pt, weight: "bold")
#show heading.where(level: 2): set text(size: 14pt, weight: "bold")
#show heading.where(level: 3): set text(size: 12pt, weight: "bold")
#show link: it => text(fill: rgb("#b01f1f"))[#it]

= Fog Mode — write-up

*Live demo:* https://mae68q2fch.execute-api.us-east-1.amazonaws.com/demo/ \
*Code:* https://github.com/Gurkirat90/fog \
*Presenter script:* companion document `demo-script.pdf`

#v(4pt)
*What this document is.* A written explanation of Fog Mode: the problem it solves, how the system works end to end, which AWS services are used and why, what verification exists, and what remains pending. For a timed, word-for-word walkthrough to speak aloud, use the presenter script instead.


== The problem

A passenger with a multi-leg train journey needs a single, timely answer to one question: *will I make my onward train, and if not, what should I do instead?* Two things make this harder than subtracting two times. First, running information is patchy — predictions arrive late, duplicate, contradict, or go stale. Second, the platform-change time is a range, not a number, and it varies by person. A good system must therefore (a) compare *both* trains, since a delay to the onward train can rescue a connection; (b) treat stale data as uncertainty, not as reassurance; and (c) surface a concrete fallback before the point of no return, without ever booking or cancelling on the passenger's behalf.

== What Fog Mode does

1. *Enter both legs.* Synthetic sample pair, or any two real dated services through any connecting station (the engine is station-agnostic; the sample uses New Delhi).
2. *One decision engine.* Freshness (10-minute report lifetime), confirmed-event precedence over forecasts, deduplication by event identity, and tight inclusive walking-allowance bounds produce one of a small set of actions: keep the plan, check a backup, prepare the backup now, verify the train, did you board?, check a later service, or journey complete.
3. *A reachable backup, honestly labelled.* Later departures from the connecting station that are actually reachable within the allowance are ranked; each is labelled _verified_ or _scheduled to verify_, with seat availability always "unknown" and the original reservation explicitly kept.
4. *Alerts that match the card.* A decision-version change suppresses any superseded pending alert and enqueues exactly one new alert carrying the same action, reason and backup — so card, worker and email can never disagree.
5. *Exploration without side effects.* Historical preview (as of an earlier report time, with a different walking allowance) never writes preferences or alerts; applying an allowance is a separate, explicit step.

== How it works

#table(
  columns: (28%, 72%),
  [*Component*], [*What it does*],
  [Decision engine (`domain/`)], [Pure evaluator: observation ordering, freshness/expiry, confirmed-change precedence, allowance comparison, backup ranking. Shared by HTTP handlers, the scheduler and previews.],
  [Journey/API (`app/`)], [Owner-scoped trips, versioned decisions with an append-only audit trace, preference and monitoring-target changes, completion and optional outcome reporting.],
  [Live adapter (`app/loko.ts`)], [Fetches schedules, live status and trains-between-stations from the Loko railway API (no key required); maps each station call to a dated observation. The local server polls it every minute.],
  [Passenger UI (`web/`)], [React + shadcn/Tailwind card: verdict, two-train tiles, transfer bar, backup details, explore/preview sliders, offline saved assessment, and an interactive route map (pan/zoom/station tap) driven by From/Connecting/To selection.],
  [Local runtime (`local/`)], [SQLite store, 1-second-to-minute scheduler, simulated inbox. The complete journey runs with `npm start`, no AWS account needed.],
  [Cloud (`cloud/`, `template.yaml`)], [Same journey code on API Gateway + Lambda + DynamoDB + EventBridge Scheduler + SNS. EventBridge fires the Clock Lambda every minute; it advances synthetic replays and polls live journeys, then invokes the Worker, which re-checks consent and version before publishing to SNS.],
)

== AWS services used

#table(
  columns: (30%, 70%),
  [*Service*], [*Role in Fog Mode*],
  [API Gateway], [Serves the passenger card and API (`/demo/` stage, throttled). Public during the demo window; the earlier IP whitelist was removed because CGNAT address rotation kept locking the operator out.],
  [Lambda (×4)], [CardApi (HTTP), Clock (minute scheduler target), Worker (SNS publisher with subscriber-digest check), Operator (trace/reset, no public route).],
  [DynamoDB], [On-demand journeys table with TTL expiry and a `work` GSI the clock queries; decision + pending alert are written conditionally, together.],
  [EventBridge Scheduler], [`rate(1 minute)` schedule scoped to a schedule group, enabled only inside the demo window (`EndUtc`, with the millisecond format the Scheduler API requires).],
  [SNS], [Single private topic; exactly one confirmed email subscription (the operator's) is accepted, matched by SHA-256 digest — the address itself is never stored in the stack.],
  [CloudWatch Logs], [One log group, 7-day retention, correlated by scheduled time / execution ID / Lambda request ID.],
  [IAM], [Least-privilege role per function; the clock may invoke only the worker, the worker may publish only to the topic. CI deploys as a dedicated `fog-ci` user, not the root key.],
  [S3], [SAM packaging staging bucket for `sam deploy --resolve-s3` (build artifacts only).],
)

Deployment is one stack (`fog-mode-demo`, currently `us-east-1`) driven by `ops/cloud.py` locally and by GitHub Actions on every push to `main` (`.github/workflows/deploy.yml`): tests first, then package and deploy with a rolling 30-day window. The live URL is printed as a stack output (`BrowserUrl`).

== Verification

- 59 automated tests: engine boundaries (tight allowance endpoints, expiry at exactly 10 minutes, confirmed-over-forecast, duplicates), HTTP/lifecycle races (concurrent workers, superseded alerts, session isolation), preview isolation, and the Loko mapping/polling adapter.
- Reference replay: 26/26 hand-labelled comparisons match expected-vs-actual exactly, including the duplicate-report and recovery steps.
- Independent fixture scorecard: 0/3 false warnings, 0/6 missed warnings, 3/12 unknowns — all three expected unknowns handled correctly.
- Browser walkthroughs on phone and desktop widths, including offline reload with a saved timestamp.
- Cloud: template validates and deploys end-to-end (stack reaches `CREATE_COMPLETE`; sample creation and card rendering verified against the live URL). SNS acceptance and inbox receipt are exercised once the operator email is subscribed and confirmed.

== Limitations and next steps

- *Data:* Loko is a community API over public enquiry sources, used here for demo purposes under its user-initiated-use terms. A production version needs a partnered data agreement and should respect the source's rate limits (the poller is deliberately gentle: two requests per journey per minute).
- *Humans:* the paired five-traveller study (time-to-correct-action vs the usual two-screen lookup) is designed and tooled but not yet run — human value is currently unmeasured, by design of the evidence so far.
- *Scope:* same-station connections only; no seat guarantees, no booking/cancellation actions, no location tracking, no PNR required.
- *Operations:* demo window is time-boxed; a public domain still needs a subdomain CNAME plus a free ACM certificate (Route 53 registration itself is paid). Root access keys used for the first deploy should be retired in favour of the `fog-ci` user.
- *Known caveat:* an email already in flight can arrive after a recovery, and an ambiguous SNS retry can duplicate — both are documented in the alert trace rather than hidden.
