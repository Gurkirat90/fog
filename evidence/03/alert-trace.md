# Prompt 3 · Passenger alert trace

| Track | Result on 2026-12-18 | Evidence |
|---|---|---|
| Stage 2 rules | PASS | 26 replay comparisons, zero mismatches. Output matched the Stage 2 evidence file. |
| Passenger card and scheduled local source | PASS | Fresh Chrome session at 390 × 844. The browser created the sample, enrolled after the initial assessment and started the replay. The loopback timer invoked the shared processor independently of browser polling. See `browser.json` and `warning-card.png` in this directory. |
| Local persistence and test delivery | PASS | `local-trace.json` contains scheduler invocation IDs, stored decision versions, one local warning publication and one local recovery publication. The simulated inbox contains both matching messages. |
| Package and infrastructure | PASS locally | `npm run package:aws` and SAM CLI 1.175.0 validation with cfn-lint 1.58.0. All four bundled handler exports loaded. The packaged API served the index and both assets. |
| AWS scheduled Lambda and DynamoDB | BLOCKED | SDK credential lookup found no credentials, region or named profiles. An authorised target account was unspecified. No AWS invocation or stored cloud decision observed. |
| SNS provider acceptance | BLOCKED | Requires deployed worker and dedicated topic with the designated confirmed subscriber. No SNS message ID observed. |
| Received email | BLOCKED | Requires access to that test inbox or a redacted receipt supplied by its owner. No received email observed. |

## Reading the local evidence

Join the browser readings to the store trace on journey, run, simulated instant, event and decision version. At 18:11, A2 produced v2 with an 8-minute gap and the 19:25 scheduled option. The duplicate A2 at 18:12 retained v2 and advanced the report ages. B2 at 18:13 produced v3 with a 28-minute gap. Match each outbox publication to its local inbox entry by publication ID and trip/run/version key. All publication IDs prefixed `local-` belong to the local test adapter.

From the project root, use `npm start` for the card. With Chrome installed, `node scripts/browser.mjs` repeats the browser check in a fresh session. Its output includes the public journey ID for `npm run operator -- trace TRIP_ID`. The full replay uses synthetic times in Asia/Kolkata.

## Completing the AWS evidence

These are operator commands for the authorised environment. Deployment and cloud checks are outstanding. Run from the project root with the pinned Node on PATH, SAM CLI and Python with boto3. The temporary validation environment on this Mac provides both SAM and boto3 under `/private/tmp/fog-stage3-tools/bin`.

1. Select the authorised AWS profile/session. Set `FOG_ACCOUNT` to its approved account number, `AWS_REGION` to its approved region and `FOG_OPERATOR_CIDR` to the browser operator’s public IPv4 address with a /32 suffix. Keep values out of the repository. The helper verifies the STS account and the project tag before operating on an existing stack.
2. Run `python ops/cloud.py deploy` with SAM on PATH. Enter the designated private inbox at the hidden prompt. The helper packages the code, deploys stack `fog-mode-demo`, sets a 30-minute UTC end, and requests confirmation on its dedicated SNS topic. Only a digest goes into the worker configuration. Confirm in the inbox and run `python ops/cloud.py check`. The worker checks for exactly one confirmed email subscriber matching the digest before publication.
3. Open the returned browser URL from the permitted network. Create a sample and capture v1 before opting in. Enable private demo email alerts and start the replay. The real schedule advances one fixture step per minute. Capture the warning and recovery cards, including the journey reference and decision version. Keep the tab open until recovery.
4. Run `python ops/cloud.py trace TRIP_ID`. Match the stored A2/v2 invocation to the clock log in the stack’s `LogGroup` output. The log contains the scheduled time, execution ID and Lambda request ID. Match the worker log on event, decision key and source invocation. Record its SNS message ID. Confirm that the repeated A2 kept v2 and that B2 produced v3.
5. Independently inspect the received emails for the matching decision key, event, recommendation and receive time. Save redacted screenshots or headers alongside the cloud trace, hiding recipient, account identifiers, session cookies and confirmation links. A publish response alone leaves the receipt track blocked.
6. Run `python ops/cloud.py pause` to disable the schedule. Use `python ops/cloud.py reset TRIP_ID` for a new run of one journey. Within the authorised window, `python ops/cloud.py resume` re-enables scheduling. After the window ends, deploy a new bounded window to repeat the cloud check.

The runtime roles restrict the API and operator to the demo table, the clock to that table, its work index and the worker, and the worker to the table and dedicated topic. Function logs share one stack-owned log group. The scheduler role permits invocation of the clock from its own schedule group/account. The time slot drives idempotency and the invocation ID records an attempt. [Scheduler context attributes](https://docs.aws.amazon.com/scheduler/latest/UserGuide/managing-schedule-context-attributes.html) · [Schedule end time](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-scheduler-schedule.html) · [SAM template validation](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/validate-cfn-lint.html)
