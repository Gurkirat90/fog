# Independent QA oracle · 18 December 2026

Recorded from PRD §§2–4 and release gates before running this audit. All times below are synthetic IST on 2026-12-18. Train A arrives at NDLS and B departs NDLS for DEMO-EAST. Both platforms are known unless specified. C is the 19:25 timetable-only backup, with seats unknown.

| ID | Facts available at decision time | Expected action | Eligible backup |
|---|---|---|---|
| Q01 | 18:10, A 18:12 and B 18:40, fresh | Keep original | — |
| Q02 | 18:11, A moves to 18:32, B remains 18:40 | Prepare backup, gap 8 | C |
| Q03 | 18:12, repeat the same A event | Same Q02 version and one logical warning across both points | C |
| Q04 | 18:13, B moves to 19:00, A still 18:32 and fresh | Keep original, gap 28 | — |
| Q05 | 18:14, older B 18:39 prediction from 18:12 arrives after Q04 | Keep original, unchanged version | — |
| Q06 | 18:11, A 18:28, B 18:40 | Keep booking and check backup, gap 12 | C |
| Q07 | 18:11, A 18:22, B 18:40 | Keep booking and check backup, gap 18 | C |
| Q08 | 18:11, A 18:21, B 18:40 | Keep original, gap 19 | — |
| Q09 | Same as Q08, passenger needs 5 extra minutes | Keep booking and check backup | C |
| Q10 | 18:20, A 18:32 freshly reported, B 19:00 sourced at 18:10 | Verify B at exact expiry | — |
| Q11 | A 18:32 known, no onward report | Verify B | — |
| Q12 | B 19:00 predicted, then confirmed cancelled at 18:11 | Check later service | C |
| Q13 | B confirmed departed at 18:11, boarding unknown | Ask whether boarded | — |
| Q14 | A 18:32 / B 18:40; only later departures cancelled or from DLI | Prepare backup, explicit empty result plus enquiry | None |

One decision point per ID. Q01–05 are one episode. Q03 and Q05 are invariance checks excluded from rates so redeliveries cannot improve a score. All other IDs score once. Count 'prepare', 'keep booking and check' and 'check later service' as warnings, 'keep original' as a nonwarning, and verification/boarding questions as unknown. Inclusive walking ties warn. False warning denominator = labelled nonwarnings; missed warning denominator = labelled warnings (including abstentions on these). Report unknown predictions/all scored, expected unknowns and whether they were handled correctly. Check exact action and fallback separately even for correctly classified warnings.

For fresh original services the fixture action deadline is B departure minus the passenger’s upper transfer time, i.e. the latest time one could start the full estimated transfer. Lead = deadline minus the first relevant warning assessment in the episode; preserve signed minutes. This measures decision notice against an explicit planning cutoff. Cancellation has no original walk-start deadline. Unknown, comfortable and duplicate points receive no new notice measurement. No observed passenger outcome is inferred.

Additional probes: retain the original reservation when switching to a backup, exclude a fallback that cannot be reached or has a confirmed departure, widen a missing platform range, accept a correctly dated reachable post-midnight call, ask about unknown boarding, reopen offline with honest ages, and compare stored state before/after historical preview. In particular test an onboard passenger who first switches to C and later sees B delayed past C: the already-booked B must not be sold back as a new backup. Also look for confident decisions from timestamps or calls that cannot physically exist on the supplied date.
