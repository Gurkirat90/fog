import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluate } from '../domain/decision.js';
import type { Decision } from '../domain/decision.js';
import { ObservationLog } from '../domain/history.js';
import { displayIST, millis } from '../domain/model.js';
import { at, backup, change, events, inbound, onward, prediction, replaySteps, trip } from '../fixtures/ndls.js';
import { scenarios } from '../fixtures/scenarios.js';
import { loadHistory, saveHistory } from '../local/history-file.js';

for (const {id, input, expected} of scenarios) {
  test(id, () => {
    const result = evaluate(input);
    assert.equal(result.action, expected.action);
    assert.equal(result.gapMinutes, expected.gap);
    assert.equal(result.backup?.call.train ?? null, expected.backup);
    if (expected.basis) assert.equal(result.backup?.basis, expected.basis);
    if (expected.reason) assert.equal(result.reason, expected.reason);
    if (expected.range) assert.deepEqual([result.allowance?.min, result.allowance?.max], expected.range);
    if (result.backup) {
      assert.equal(result.backup.seats, 'unknown');
      assert.equal(result.noBackupReason, null);
    } else {
      assert.ok(result.noBackupReason);
    }
    assert.deepEqual(result, evaluate(input));
  });
}

const sample = scenarios[0]!.input;
test('persistent replay retains late input and reconstructs knowledge at ingestion time', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fog-history-test-'));
  try {
    const path = join(dir, 'events.json');
    const run = () => {
      let history = new ObservationLog();
      let previous: Decision | undefined;
      const decisions: Decision[] = [];
      let warnings = 0;
      for (const step of replaySteps) {
        for (const id of step.events) history.append({...events[id], ingestedAt: at(step.clock)});
        saveHistory(path, history);
        history = loadHistory(path);
        const d = evaluate({...sample, asOf: at(step.clock), history, previous});
        if (d.action === 'Prepare the backup now' && d.version !== previous?.version) warnings++;
        assert.deepEqual([d.action, d.gapMinutes, d.version, warnings], [step.action, step.gap, step.version, step.warnings]);
        decisions.push(d);
        previous = d;
      }
      assert.equal(history.records().length, 5);
      assert.ok(history.records().some(e => e.id === 'B-late'));
      assert.equal(decisions[2]!.changedAt, at('18:11'));
      assert.equal(decisions[2]!.legs.inbound.ageMinutes, 1);
      // At 18:12 the 18:12 source report hasn't reached the system. At 18:14 it is older than B2.
      for (const [clock, id] of [['18:10', 'B1'], ['18:12', 'B1'], ['18:14', 'B2']] as const) {
        const snapshot = evaluate({...sample, history, asOf: at(clock)});
        assert.equal(snapshot.legs.onward.eventId, id);
      }
      return decisions;
    };
    assert.deepEqual(run(), run());
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});

test('equal source times use correction revision then event ID independently of load order', () => {
  const corrected = {...prediction('C1', onward, '18:45', '18:10'), revision: 1};
  const tie = {...prediction('C2', onward, '19:00', '18:10'), revision: 1, ingestedAt: at('18:12')};
  const rows = [events.A2, events.B1, tie, corrected];
  for (const order of [rows, [...rows].reverse()]) {
    const history = new ObservationLog(order);
    assert.equal(evaluate({...sample, history}).legs.onward.eventId, 'C1');
    assert.equal(evaluate({...sample, history, asOf: at('18:12')}).legs.onward.eventId, 'C2');
  }
});
test('duplicates retain first receipt; conflicting event ID is rejected without replacing the report', () => {
  const log = new ObservationLog([{...events.B1, ingestedAt: at('18:12')}, events.B1]);
  assert.equal(log.records()[0]?.ingestedAt, events.B1.ingestedAt);
  assert.throws(() => log.append({...events.B2, id: 'B1'}), /Conflicting/);
  assert.equal(log.records().length, 1);
});
test('call identity isolates stop, station, leg and service date', () => {
  const history = new ObservationLog([events.B1]);
  for (const call of [{...onward, stop: 2}, {...onward, station: 'DLI'},
    {...onward, serviceDate: '2026-12-17'}, {...onward, leg: 'arrival' as const}]) {
    assert.equal(history.at(call, millis(at('18:11'))).time, null);
  }
});
test('later confirmed running correction clears cancellation only after receipt', () => {
  const history = new ObservationLog([events.B1, events.A2, change(onward, 'cancelled'), change(onward, 'running', '18:12')]);
  assert.equal(evaluate({...sample, history}).action, 'Check a later service');
  assert.equal(evaluate({...sample, history, asOf: at('18:12')}).action, 'Prepare the backup now');
});
test('invalid or physically impossible times produce verification', () => {
  for (const time of [null, '2026-02-30T18:32:00+05:30', '18:32', at('17:00')]) {
    const history = new ObservationLog([events.B1, {...events.A2,
      report: {kind: 'time', status: 'predicted', platform: '1', time}}]);
    assert.equal(evaluate({...sample, history}).action, 'Verify the named train');
  }
  const history = new ObservationLog([events.A2, {...events.B1,
    report: {kind: 'time', status: 'confirmed', time: at('18:40'), platform: '2'}}]);
  assert.equal(evaluate({...sample, history}).action, 'Verify the named train');
  assert.throws(() => new ObservationLog([{...events.A2, ingestedAt: at('18:10')}]), RangeError);
  assert.throws(() => evaluate({...sample, asOf: 'today'}), RangeError);
});
test('actual departure remains authoritative after later forecasts and expiry', () => {
  const history = new ObservationLog([{...events.B1,
    report: {kind: 'time', status: 'confirmed', time: at('18:09'), platform: '2'}}, events.B2]);
  const d = evaluate({...sample, history, asOf: at('18:30')});
  assert.equal(d.action, 'Check a later service');
  assert.equal(d.backup, null);
  assert.ok(d.enquiry);
});
test('invalid allowance cannot yield a comfortable decision', () => {
  for (const extraMinutes of [NaN, -1, 0.5]) {
    assert.equal(evaluate({...sample, trip: {...trip, extraMinutes}}).action, 'Correct the journey');
  }
});
test('eligible ties use stable dated call identity; train changes are scoped', () => {
  const other = {...backup, train: 'D'};
  for (const candidates of [[other, backup], [backup, other]]) {
    assert.equal(evaluate({...sample, candidates}).backup?.call.train, 'C');
  }
});
test('different boarding status and terminal monitoring precede stale estimates', () => {
  assert.equal(evaluate({...sample, trip: {...trip, ended: true}, asOf: at('18:35')}).action, 'Journey complete');
  assert.equal(evaluate({...sample, history: new ObservationLog([events.A2, change(inbound, 'cancelled')])}).enquiry, true);
});
test('full instants and per-leg evidence match the hand-authored example', () => {
  const d = evaluate(sample);
  assert.equal(displayIST(d.backup!.departure), '18/12/2026, 19:25:00 IST');
  assert.equal(displayIST(d.backup!.earliestBoarding), '18/12/2026, 18:50:00 IST');
  assert.deepEqual([d.legs.inbound.ageMinutes, d.legs.onward.ageMinutes], [0, 1]);
  assert.equal(d.backup!.evidence.source, 'Synthetic winter timetable');
  assert.equal(d.label, 'Demo journey');
});

test('empty shortlist and stale evidence require enquiry; a negative gap is actionable', () => {
  const noBackup = evaluate({...sample, candidates: []});
  assert.equal(noBackup.enquiry, true);
  assert.match(noBackup.noBackupReason!, /No eligible/);
  const risk = evaluate({...sample, history: new ObservationLog([
    events.A2, prediction('early-B', onward, '18:29', '18:11')])});
  assert.equal(risk.gapMinutes, -3);
  assert.equal(risk.action, 'Prepare the backup now');
  assert.equal(evaluate({...sample, asOf: at('18:20')}).enquiry, true);
});
test('malformed evidence cannot enter the restored history as a fresh forecast', () => {
  const stored = JSON.parse(JSON.stringify(events.A2));
  stored.report.status = 'unverified';
  assert.throws(() => new ObservationLog([stored]), /Invalid time report/);
  assert.throws(() => new ObservationLog([change(inbound, 'departed')]), /Invalid confirmed change/);
});
