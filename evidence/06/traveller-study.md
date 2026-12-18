# Five-traveller paired study · facilitator copy

**Human evidence pending.** Zero of five people observed; zero completed pairs. Correctness rates, cancellation errors, paired time savings and medians are unavailable. The recorded Chrome runs are engineering checks.

## Materials and assignment

Open the offline [study materials](study-materials.html) locally. The moderator selects the assigned launch link, then hands the device to the participant. Fog uses a frozen rendering of the passenger assessment with working disclosures. The manual condition starts with the inbound train status and links to a separate onward status and backup timetable. Both get the same dated service facts and forward-only synthetic knowledge. Seat enquiries in the pack give the same unknown seat status. Use one device, viewport and input method for both trials. This measures decision reading and lookup under controlled facts. Performance on continuously updating journeys or actual commercial status apps needs a field study.

| ID | First | Second |
|---|---|---|
| P01 | Fog A | Manual B |
| P02 | Manual A | Fog B |
| P03 | Fog B | Manual A |
| P04 | Manual B | Fog A |
| P05 | Fog A | Manual B |

Both conditions appear once per traveller. Order alternates, and which case belongs to Fog varies. Five pairs leave a 3:2 first-workflow split. Change neither assignment nor answers after seeing results. Withhold the facilitator sheet and the other condition during each task.

## Independent answer key

Pre-labelled before rendering the study. Both cases are NDLS, 18 December, same booked destination DEMO-EAST, still inbound with luggage, known platforms and a 12–18 minute estimated transfer. The extra 20 minutes in B shifts every relevant clock time equally. Train letters on the two NDLS alternatives swap to reduce answer recall.

| Case | As of / ages A,B | A arrival / B departure | Alternative departures | Expected final answer |
|---|---|---|---|---|
| A | 18:11 / 0,1 min | 18:32 / 18:40 | D at NDLS 18:47, E at DLI 19:05, C at NDLS 19:25 | Prepare a backup. The gap is 8 min and full walk ends at 18:50. Check C at 19:25, timetable only, seats unknown. Original reservation stays held. |
| B | 18:31 / 0,1 min | 18:52 / 19:00 | C at NDLS 19:07, E at DLI 19:25, D at NDLS 19:45 | Prepare a backup. The gap is 8 min and full walk ends at 19:10. Check D at 19:45, timetable only, seats unknown. Original reservation stays held. |

## Task script

1. Obtain voluntary consent locally. Use only the assigned P-number. Offer withdrawal without explanation. Give the same neutral practice on navigating a disclosure and a link. Keep the cases hidden until timing starts.
2. For both tasks read: “You are approaching New Delhi with luggage. Your onward reservation is confirmed. This update has just arrived. Tell me your next action and which later service, if any, you would check. Tell me what you know about seats and your current reservation. Say ‘final’ when you have decided.” No coaching, hints or correctness feedback between tasks.
3. Start a stopwatch when the first assigned screen is visible. Stop at “final”, withdrawal, or 180 seconds. Record the final words and elapsed seconds. Count each deliberate opening of a train status, timetable, backup detail or enquiry, including revisits. The initial supplied screen counts as zero. Record any volunteered intention to cancel and any belief that checking switched or cancelled the booking. After timing, ask once, “What happened to the original reservation?” Record any change separately from the timed answer.
4. Reset to the assigned second link. Record the second trial independently. Debrief only after both trials. Never collect a PNR, address or other contact detail in the sheet.

## Recording and analysis

[Blank results sheet](traveller-results.csv). Use yes/no/unknown where applicable; leave unobserved measures blank and record why. Report action correctness and reachable service/time correctness separately. Primary success requires both in a completed trial. Preserve seat/booking comprehension and mistaken cancellation separately so a fast but misleading answer remains visible. Record elapsed time for an incorrect final answer but leave time-to-correct missing. Treat timeout as censored at 180 s and withdrawn as missing. No imputation.

For each person transfer the two trial scores below. Compute manual minus Fog seconds only when both final answers were correct; compute the time ratio only for positive observed Fog time. Show each person's lookup difference and any cancellation errors even when available timing pairs are fewer. Report correct/completed and completed/assigned by workflow, cancellation errors/known responses, unknowns, median seconds per workflow on the same correct pairs, median paired difference and ratio, and median lookups with contributing counts. For an even count average the two middle sorted values. Stratify descriptively by condition order. This convenience sample supports a formative result on these cases only.

| Person | Fog correct / seconds / lookups / cancellation error | Manual correct / seconds / lookups / cancellation error | Paired seconds saved / ratio | Notes |
|---|---|---|---|---|
| P01 | | | | |
| P02 | | | | |
| P03 | | | | |
| P04 | | | | |
| P05 | | | | |

Regenerate the participant file with `npm run build && node scripts/study-materials.mjs`. Rebuild after changing passenger copy to keep the frozen stimuli traceable.
