import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { evaluate } from '../domain/decision.js';
import type { Decision } from '../domain/decision.js';
import { ObservationLog } from '../domain/history.js';
import { displayIST } from '../domain/model.js';
import { at, backup, events, replaySteps, trip } from '../fixtures/ndls.js';
import { scenarios } from '../fixtures/scenarios.js';
import { loadHistory, saveHistory } from '../local/history-file.js';

let checks = 0;
let mismatches = 0;
function compare(id: string, inputs: object, expected: object, actual: object) {
  checks++;
  const ok = isDeepStrictEqual(expected, actual);
  if (!ok) mismatches++;
  console.log(JSON.stringify({id, inputs, expected, actual, mismatch: !ok}));
}

console.log('Demo journey | NDLS | Asia/Kolkata | synthetic winter timetable');
const dir = mkdtempSync(join(tmpdir(), 'fog-replay-'));
try {
  const file = join(dir, 'history.json');
  let log = new ObservationLog();
  let previous: Decision | undefined;
  let warnings = 0;
  for (const step of replaySteps) {
    const batch = step.events.map(id => events[id]);
    for (const event of batch) log.append({...event, ingestedAt: at(step.clock)});
    saveHistory(file, log);
    log = loadHistory(file);
    const decision = evaluate({trip, history: log, candidates: [backup], asOf: at(step.clock), previous});
    if (decision.action === 'Prepare the backup now' && decision.version !== previous?.version) warnings++;
    compare(step.clock, {asOf: displayIST(at(step.clock)), events: batch.map(e => [e.id, e.sourceAt, e.report]),
      arrival: decision.legs.inbound.instant, departure: decision.legs.onward.instant},
      {action: step.action, gap: step.gap, version: step.version, warnings: step.warnings},
      {action: decision.action, gap: decision.gapMinutes, version: decision.version, warnings});
    previous = decision;
  }
} finally {
  rmSync(dir, {recursive: true, force: true});
}
for (const {id, input, expected} of scenarios) {
  const d = evaluate(input);
  compare(id, {asOf: displayIST(input.asOf), arrival: d.legs.inbound.instant, departure: d.legs.onward.instant,
    stations: [input.trip.inbound.station, input.trip.onward.station], extraMinutes: input.trip.extraMinutes,
    events: input.history.records().map(e => e.id), candidates: input.candidates.map(c => c.train)},
    expected, {
      action: d.action, gap: d.gapMinutes, backup: d.backup?.call.train ?? null,
      ...('range' in expected && {range: [d.allowance?.min, d.allowance?.max]}),
      ...('basis' in expected && {basis: d.backup?.basis}),
      ...('reason' in expected && {reason: d.reason})
    });
}
console.log(checks + ' checks, ' + mismatches + ' mismatches');
if (mismatches) process.exitCode = 1;
