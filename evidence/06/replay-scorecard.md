# Replay scorecard

Synthetic NDLS planning decisions, 18 December 2026, Asia/Kolkata. See [prelabels and scoring rules](expectations.md). Reproduce with `npm run scorecard --silent`.

| ID | Clock IST | Expected | Observed | Gap min | Backup | v | First warning IST | Deadline IST | Notice min | Check |
|---|---|---|---|---:|---|---:|---|---|---|---|
| Q01 | 18:10 | Keep the original plan | Keep the original plan | 28 | — | 1 | — | 18:22 | no warning | PASS |
| Q02 | 18:11 | Prepare the backup now | Prepare the backup now | 8 | C | 2 | 18:11 | 18:22 | 11 | PASS |
| Q03 | 18:12 | Prepare the backup now | Prepare the backup now | 8 | C | 2 | 18:11 | — | repeat | PASS |
| Q04 | 18:13 | Keep the original plan | Keep the original plan | 28 | — | 3 | — | 18:42 | no warning | PASS |
| Q05 | 18:14 | Keep the original plan | Keep the original plan | 28 | — | 3 | — | — | repeat | PASS |
| Q06 | 18:11 | Keep the booking and check a backup | Keep the booking and check a backup | 12 | C | 1 | 18:11 | 18:22 | 11 | PASS |
| Q07 | 18:11 | Keep the booking and check a backup | Keep the booking and check a backup | 18 | C | 1 | 18:11 | 18:22 | 11 | PASS |
| Q08 | 18:11 | Keep the original plan | Keep the original plan | 19 | — | 1 | — | 18:22 | no warning | PASS |
| Q09 | 18:11 | Keep the booking and check a backup | Keep the booking and check a backup | 19 | C | 1 | 18:11 | 18:17 | 6 | PASS |
| Q10 | 18:20 | Verify the named train | Verify the named train | — | — | 1 | — | — | no warning | PASS |
| Q11 | 18:11 | Verify the named train | Verify the named train | — | — | 1 | — | — | no warning | PASS |
| Q12 | 18:11 | Check a later service | Check a later service | — | C | 1 | 18:11 | — | no valid deadline | PASS |
| Q13 | 18:11 | Did you board? | Did you board? | — | — | 1 | — | — | no warning | PASS |
| Q14 | 18:11 | Prepare the backup now | Prepare the backup now | 8 | — | 1 | 18:11 | 18:22 | 11 | PASS |

False warnings: **0/3** labelled nonwarning points. Missed warnings: **0/6** labelled warning points. Unknown decisions: **3/12** scored points; correctly handled expected unknowns: **3/3**.

14/14 exact checks. Q03 and Q05 test invariance and are excluded from rate denominators. Q01–Q05 produced 1 distinct warning version(s).

Valid warning/deadline pairs: 5/6 labelled warnings. Signed notice values in row order: 11, 11, 11, 6, 11 minutes. Q12 has a confirmed cancellation and no usable original departure deadline. These are decision timestamps; delivery, passenger exposure and real boarding are unmeasured.
