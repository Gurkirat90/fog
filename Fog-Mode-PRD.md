# Fog Mode | Product requirements

**Decision under design** · A passenger aboard a delayed train needs to know whether to keep their onward plan, prepare a backup, or verify an uncertain update before the junction.

**First release** · Two booked services, one change at New Delhi railway station (NDLS), one passenger travelling home with luggage. Prove the full decision on AWS with a dated, visibly simulated winter timetable. New Delhi is a pilot choice. The walking times, thresholds, performance targets and prices below are hypotheses.

**Product thesis** · A booking platform knows the journey it sold. A running-status service knows where a train was last reported. A service that also learns how long transfers actually take, and which alternatives people can successfully board, can help either company answer a harder question while the traveller still has options. The initial commercial product would be a connection-assessment API and passenger card embedded after booking.

## What would justify building a business?

| Hypothesis | Early test | Decision |
|---|---|---|
| Fog Mode can make some decisions ten times faster. | Time the task from seeing the disruption to correctly identifying both the next action and a usable backup. A drop from 180 seconds to 18 seconds would be 10×. These are example values. | Claim only the observed ratio, with task, sample size and error counts. A faster wrong answer fails. |
| Transfer outcomes add information beyond the timetable. | On later, held-out journeys, compare a simple two-ETA rule with a rule that also uses station observations. Measure missed risks and false warnings at comparable alert volume. | Expand to another junction once the additional data improves decisions and its collection cost is supportable. |
| A booking partner will pay for those better decisions. | Ask one partner to supply its baseline support-contact rate, cost per contact and eligible trip volume, then run a priced pilot. | Proceed when observed savings exceed integration and operating costs and a buyer commits to paying. |

The Ministry of Railways reported loss of punctuality for 12.1% of scheduled Northern Railway Mail/Express trains during the winter periods it examined. Passenger-level missed-connection frequency and willingness to pay remain open questions. Existing substitutes already include train tracking, booking-linked journeys and custom transfer allowances. [Ministry of Railways](https://sansad.in/getFile/loksabhaquestions/annex/187/AS165_a81ZMN.pdf?source=pqals) · [CRIS train enquiry](https://cris.org.in/loadpage?page=proNTES) · [IRCTC connecting journeys](https://contents.irctc.co.in/en/Scilent%20feature%20of%20connecting%20train.pdf) · [DB Navigator](https://int.bahn.de/en/booking-information/db-navigator)

## 1. System architecture

| Layer | Weekend release | What earns further investment |
|---|---|---|
| Data | Dated train calls at NDLS, service changes, platform assumptions, observation timestamps and an optional outcome. Every scenario is marked “Demo journey”. | Licensed running data and partner-linked journey outcomes, with rider consent where applicable. |
| Intelligence | Compare both train times against a transfer range. Replay events in time order and simulate a change in walking allowance. | Model arrival and departure uncertainty jointly during shared disruptions. Validate transfer-time ranges by station, platform pair and time band. |
| Decision | Select one next action, identify its reason and rank feasible later departures. Save one versioned decision per meaningful change. | Evaluate whether acting on the advice improves recovery time or partner support cost. |
| Narrative | A short instruction, the minutes behind it and the age of each report. Generate copy from the same structured decision used by the app and alert. | Give the booking partner an auditable explanation of exactly what its customer saw. |
| Interface | One mobile trip card, a backup detail view and a clearly labelled what-if view. | Embed the same card in a booking confirmation or an agent's support screen. |

**AWS path.** The passenger opens a sample trip or enters two dated services. A small web client calls an API Gateway endpoint backed by Lambda. EventBridge Scheduler advances the demo feed and triggers freshness checks. Lambda evaluates active trips. DynamoDB holds observations, trip preferences, the last decision and pending alerts. An alert worker publishes a changed action to SNS for a confirmed demo email address. Show the matching event ID, stored decision and received email in the recording.

**Delivery contract.** Order observations by source event time per service and stop. Use service date plus train and station identifiers across midnight. A late event stays in history but cannot roll the current view back. Save the decision and pending alert together. Use the trip and decision version as the alert key, retry pending deliveries, and discard superseded alerts before sending. Standard email delivery can duplicate on ambiguous retries. The trip card always shows the current version and its timestamp. At partner scale, ingest each train event once and look up the active trips it affects.

## 2. Data strategy and compounding advantage

| Record | Minimum fields | Why collect it |
|---|---|---|
| Service observation | Service date, train, stop, station code, scheduled and predicted or actual time, platform if known, cancellation status, source, observation time and ingestion time | Reconstruct what the system could genuinely know at any decision point. |
| Transfer assumption | Station, platform pair or unknown, walking allowance range, passenger-selected extra minutes, origin and version of the estimate | Explain the estimate and later test whether station-specific data helps. |
| Decision exposure | Pseudonymous trip ID, decision version and time, inputs available, action shown, backup offered, delivery or view evidence if available | Distinguish a calculation from advice the passenger received. |
| Journey outcome | Original boarded, backup boarded, other outcome or unknown, optional transfer-duration band and confirmation source | Learn which decisions help. End-of-trip confirmation takes one tap and is optional. |

The valuable dataset pairs **what was known before the change** with **what happened afterwards**. A missed train gives no precise walking time. A passenger who switched early gives no factual answer about whether they would have boarded the original. Keep those outcomes distinct. Track feedback coverage and compare responders with all monitored journeys. Sparse platform pairs use the broader station range and carry an “estimated” label.

**Defensibility test.** A larger ticketing app can copy the alert and may have better distribution. The proposed advantage is permission to aggregate useful outcome data across participating sellers, plus measurable gains at individual junctions. Negotiate those rights before counting partner data toward that advantage. Compare performance against a partner using the same live feed and a fixed transfer allowance. If outcomes add little or cannot be reused, price the product as a workflow integration. National-scale defensibility would still be unproven.

The demo needs no PNR, passenger name, precise location or ticket upload. Separate the notification address from analytics. For a commercial pilot, agree on retention, deletion and permitted aggregation with each partner before collecting outcomes.

## 3. Decision logic

For a fresh pair of observations, compute the available minutes from Train A's expected arrival to Train B's expected departure at the **same station**. Compare that gap with the range needed to alight, change platforms and reach the coach. In the demo, a known transfer takes an illustrative 12–18 minutes. “I need 5 more minutes” shifts both bounds to 17–23. An unknown platform uses a wider, labelled station default.

| Condition, evaluated in order | Passenger decision | Product behaviour |
|---|---|---|
| Passenger confirms boarding or ends monitoring | Journey complete | Close the trip and stop alerts. |
| Onward service is confirmed cancelled, or has departed while the passenger is confirmed still inbound | Check a later service | Explain the confirmed event. If the train has departed and the passenger's boarding status is unknown, ask if they boarded. |
| Either needed estimate is missing or past its freshness limit | Verify the named train | Show the last report, its age and an official enquiry handoff. In the replay, estimates expire after 10 minutes. Validate the threshold against real feed cadence before launch. |
| Gap exceeds the upper transfer estimate | Keep the original plan | Show spare minutes. Update quietly unless this restores a previously threatened connection. |
| Gap lies within the range, including either boundary | Keep the booking and check a backup | Explain what could change the decision. Give the passenger an option they can inspect now. |
| Gap falls below the lower estimate | Prepare the backup now | Surface the earliest plausible later departure. The passenger controls booking and cancellation. |

**Fallback eligibility.** Require the same station code, the requested destination, correct operating date, a service still expected to run and sufficient time to reach it. Use the passenger's upper transfer allowance for that candidate. Prefer a freshly verified departure. If only a timetable is available, present it as a scheduled option to verify. Make seat availability explicit. Recheck the shortlist when the inbound train slips, including after midnight. If no candidate qualifies, show that result and the enquiry handoff.

**Decision economics.** Checking a possible backup costs attention. Abandoning a confirmed reservation can cost money and a seat. That asymmetry justifies a low-cost “check” action as soon as the transfer is marginal. Later, estimate the expected cost of each reversible action using observed waits, fallback availability and passenger preferences. Treat a weather disruption as a possible common cause of both trains' delays. Multiplying two independent delay probabilities would give misleading confidence.

## 4. Behavioral design and repeat use

| Passenger moment | Interaction | How to tell whether it helps |
|---|---|---|
| Anticipation and curiosity | Show what would change the answer, such as “An onward departure after 18:50 would give you the full estimated transfer time.” Offer a visible next check and notify on a changed action. | Passenger can explain when they should check again. Count unnecessary refreshes as friction. |
| Loss aversion and opportunity | Put the existing reservation and the reversible “Check backup” action together. State the remaining opportunity in minutes. | Fewer passengers interpret a warning as an instruction to cancel. |
| Authority and social proof | Show source, timestamp and whether a number is simulated, observed or estimated. Once sufficient data exists, disclose the number and time window of comparable transfers behind a range. | Passengers distinguish a verified departure from a scheduled option in a comprehension test. |
| Feedback and identity | Ask “Which train did you take?” once at the end. On their next journey, let passengers reuse the extra walking time they chose. | Measure outcome coverage and reuse among passengers taking another eligible trip. |

Retention should be measured **per eligible journey**. A traveller going home twice a year can be a fully retained user. The growth loop is a partner adding “Monitor this connection” after booking, more completed journeys contributing outcomes, and demonstrably better advice giving the partner a reason to enable more routes. Until those gains are measured, this is a distribution hypothesis.

## 5. Monetization

**Economic buyer:** Head of customer operations or post-booking product at a rail booking platform. The first sales question is “How many support contacts do threatened connections generate, and how much does one cost you to resolve?” A passenger saving two hours is meaningful. Pricing against that saving requires knowing how much of it the buyer captures.

| Tier | What the buyer gets | Basis for charging |
|---|---|---|
| Passenger | Connection assessment, reason, update age and a backup handoff | Included in the partner journey. Everyone receives the complete time-sensitive decision. |
| Partner pilot | One junction, embedded card, outcome reporting and a comparison cohort | Fixed pilot fee negotiated against integration effort and the buyer's baseline. |
| Enterprise | Multiple junctions, decision API, decision history for support agents, reliability commitments and operational reporting | Annual minimum plus monitored-trip volume, with higher tiers for coverage and service commitments. |

**Illustrative price ceiling.** At 100,000 eligible journeys per month, a reduction in support contacts from 8% to 6% avoids 2,000 contacts. At an assumed ₹100 variable cost per contact, the gross saving is ₹2 lakh per month. Capturing 25% would imply **₹50,000/month or ₹6 lakh/year** before costs. This is a pricing experiment. If the partner saves only staffing time it cannot redeploy, the cash benefit is smaller. Subtract data licensing, notifications, infrastructure and support costs from the fee to assess margin. Premium pricing requires a paying pilot with repeatable benefits.

## 6. Mobile experience

**Entry.** “Try a sample journey” opens a working trip in one tap. Manual entry accepts both train numbers, their service dates and destination. Show the interchange before the passenger starts monitoring. A different Delhi terminal produces a specific explanation and lets the passenger correct the input.

**Primary screen, simulated state**

> **Prepare a backup for your connection at New Delhi**  
> You have **8 min** to change. Allow **12–18 min** with your suitcase.  
> Your train arrives **18:32** · updated 2 min ago  
> Onward train leaves **18:40** · updated 3 min ago  
> **Check the 19:25 service** · seat availability unknown  
> Why this changed · Explore transfer time

The action is the largest element. A two-train timeline places the transfer window between arrival and departure. Use text and an icon for each state. A single animation moves the departure marker when a new update arrives, with a static equivalent for reduced motion.

**Explore.** A slider changes the passenger's extra transfer allowance in a clearly labelled preview. A time scrubber replays past observations using only information available at the selected moment. Tapping “Why this changed” reveals the two timestamps, transfer assumption and previous decision. Previewing a scenario never sends an alert. “Use this allowance” explicitly applies a preference. Returning to the current view takes one tap.

**Recovery and completion.** Backup details show station, destination, service date, earliest feasible boarding time, evidence age and an availability-check handoff. The passenger can keep monitoring the original, switch monitoring to the backup, or end the trip. On a lost connection, keep the last assessment readable with an offline timestamp.

## 7. Failure analysis

| Failure or drop-off | Defence and acceptance check |
|---|---|
| No authorised live feed for the event | Run the entire AWS flow on visibly labelled synthetic events. A replay must work without an external rail API. |
| Old or conflicting information generates false reassurance | Display per-leg age, expire stale estimates and keep confirmed events authoritative. Inject an old update after a newer one and verify the decision holds. |
| The passenger mistakes a suggestion for a replacement ticket | Mark availability unknown until verified. Test whether passengers understand they still hold their original reservation. |
| Walking time is wrong for an unfamiliar platform or a passenger needing assistance | Offer extra time, widen uncertain ranges and show the assumptions. Test boundary cases with the slider. |
| A fallback is cancelled, leaves tomorrow, or departs from Old Delhi | Check status, service date and exact station. Test all three with fixtures. |
| Setup or alert permission causes abandonment | Let the passenger see the first assessment before opting into notifications. Track entry, first assessment, opt-in and outcome as separate steps. |
| A burst of updates causes alert fatigue or stale email | Coalesce unchanged actions and skip superseded pending alerts. Check duplicate, out-of-order and recovery sequences. |
| Incumbent copies the interface or restricts data access | Secure data rights, measure the incremental value of transfer outcomes and integrate into more than one partner workflow before expanding fixed costs. |

## Release gates and demo

1. **A judge can complete the journey.** Start with the sample, see a risk change, inspect the reason and find a reachable backup. No sign-in or PNR is needed.
2. **The replay proves the decision.** With arrival at 18:32 and departure at 18:40, expect an 8-minute gap and one backup warning. Repeat the event and expect no new warning decision. Move departure to 19:00 on a fresh observation and expect “Keep the original plan”. Replay one stale input, a tight boundary, and a case with no eligible backup.
3. **AWS is visible.** In a recording under three minutes, spend roughly 20 seconds on the passenger, 80 on the decision and recovery, 35 on the AWS event and delivered notification, and 25 on the measured result or remaining validation. Label simulated journeys throughout.
4. **Value is measured.** Run a small counterbalanced test with five travellers using equivalent cases and their usual two-screen workflow. Record the correct action, elapsed time, lookups and mistaken cancellations. Report individual results as well as medians. In the replay, report false warnings, missed warnings, unknown cases and minutes of notice against predefined scenario outcomes. Keep replay results separate from human results.
5. **Commercial expansion has its own gate.** With a consenting partner, compare normal service with normal service plus Fog Mode, assigning by journey party and keeping existing alerts available in both groups. Predefine support contacts per 1,000 eligible trips and guardrails for incorrect warnings and verification failures. Check results by disruption day, report uncertainty and count missing outcomes. Pilot conversion, margin and measurable incremental benefit determine whether to expand.

**First implementation slice:** Build the 18:32/18:40 example from event ingestion through stored decision, passenger card and one received alert. Replay the 19:00 recovery. This exercises the product's central promise before work begins on secondary screens.
