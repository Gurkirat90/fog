#set page(paper: "a4", margin: (x: 20mm, y: 18mm), numbering: "1")
#set text(font: "Libertinus Serif", size: 11pt, lang: "en")
#set heading(numbering: none)
#show heading.where(level: 1): set text(size: 20pt, weight: "bold")
#show heading.where(level: 2): set text(size: 14pt, weight: "bold")
#show heading.where(level: 3): set text(size: 12pt, weight: "bold")
#show link: it => text(fill: rgb("#b01f1f"))[#it]

= Fog Mode — demo script and write-up

*Live demo:* https://mae68q2fch.execute-api.us-east-1.amazonaws.com/demo/ \
*Code:* https://github.com/Gurkirat90/fog

#v(4pt)
*How to use this document.* Part 1 is a word-for-word presenter script (about 3–4 minutes spoken, plus pauses while the demo ticks). Stage directions are in *[brackets]*. Part 2 is the written explanation of the project: the problem, how it works, which AWS services do what, and what is still pending.

= Part 1 — Presenter script

== Opening (30 seconds)

*[Open the live URL on screen.]*

"Hi — this is Fog Mode. You're taking two trains home, and your first train is running late. Enter both legs of the trip, and Fog Mode tells you whether your connection is at risk — and if it is, it hands you the next service you could take instead.

The hard part of this problem isn't the arithmetic. It's deciding *when to raise an alarm* when train information is patchy, and when the time it takes to change platforms is itself an estimate."

== The demo journey (90 seconds)

*[Click "Try a sample journey".]*

"This is our synthetic sample: Train A arrives at New Delhi at 18:12, Train B leaves at 18:40. Twenty-eight minutes to change — comfortably fine, so the card says *Keep the original plan*.

Notice what's on screen: both trains, their platforms, and how old each report is. That freshness matters — you'll see why in a moment."

*[Enable alerts, then Start replay. Wait for the flip.]*

"At 18:11, Train A is delayed to 18:32. Now there are only eight minutes between the trains, but changing platforms takes twelve to eighteen. So the advice flips to *Prepare the backup now* — and it names the next reachable service, the 19:25, while being explicit that seats are unknown and your original reservation stays valid. Fog Mode never books or cancels anything; it advises, you decide.

One more tick, because the same delay report arrives twice — watch the decision version. It stays at version two, and only one warning is ever sent. Duplicates don't spam you."

*[Wait for recovery.]*

"And then the interesting bit: Train B itself is delayed, to 19:00. That *restores* the connection — twenty-eight minutes again — and the card flips straight back to *Keep the original plan*, decision version three. A delay to your second train can save your connection, and the app has to notice that too."

== When information is patchy (45 seconds)

*[Open "Explore time and walking allowance", scrub to 18:11, add +5 minutes.]*

"The twelve-to-eighteen-minute walking allowance is an estimate — some people move faster, some slower, some have luggage. So the card can be explored: drag the report time back to 18:11 and add five minutes, and you see the old eight-minute gap measured against a seventeen-to-twenty-three-minute walk. Previewing changes nothing — your live trip is untouched until you explicitly apply an allowance.

And if reports simply stop arriving, they expire after ten minutes and the advice degrades honestly to *verify the named train* instead of pretending certainty it doesn't have. That 'I don't know' state is a feature."

== Real trains, any station (45 seconds)

*[End this journey, open "Enter dated services". Pick From / Connecting / To stations from the dropdowns, enter two real train numbers (for example via Kanpur Central), and Assess. Pan and zoom the map.]*

"The demo pair is synthetic, but nothing in the app is tied to it — or to Delhi. Pick any connecting station, enter two real train numbers, and within seconds you have live arrivals and departures from the Loko railway API, plotted on the map. Drag to pan, scroll to zoom, tap any station.

From here the server polls both trains every minute. If the gap collapses, you get the same backup advice — against real, later departures from that station — and an email alert."

== Architecture and close (40 seconds)

*[Show the architecture summary below, or just talk.]*

"Under the hood it's deliberately boring, in a good way. One shared decision engine powers the web card, the scheduled worker, and historical previews — so the advice, the alert, and the explanation are always the same decision. On AWS: API Gateway serves the card, a one-minute EventBridge schedule wakes a Lambda clock, DynamoDB holds each journey and its pending alert atomically, and a worker Lambda publishes to SNS — which emails only me, the demo subscriber.

Everything deploys from `main` via GitHub Actions. What I'd build next: partner-provided live data instead of a community API, a public domain with a certificate, and the five-traveller study we designed but haven't run yet — the honest gap in this project is measured human value, not technology."

*[Pause. Take questions.]*

== If something goes wrong

- *Live API is slow:* the card falls back to last-known reports and says so; after ten simulated minutes it asks you to verify.
- *Wrong station pair:* the form explains the mismatch (e.g. NDLS vs DLI) and offers a one-click correction.
- *Email hasn't arrived:* alerts are opt-in per journey; check the journey trace (decision version + event) before assuming the pipeline broke.

= Part 2 — Write-up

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
