import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalStore } from '../local/store.js';
import { baseline } from '../app/journey.js';
import { callFromSchedule, observationFromLive, pollLive, resolveLiveTrip } from '../app/loko.js';
import { validCall } from '../domain/model.js';

const schedule12952 = {train_number:'12952', stations:[
  {code:'NDLS', arr_time:'', dep_time:'16:55', day:1, platform:'3', is_stop:true},
  {code:'KOTA', arr_time:'21:30', dep_time:'21:40', day:1, platform:'2', is_stop:true},
]};
const schedule12951 = {train_number:'12951', stations:[
  {code:'KOTA', arr_time:'02:10', dep_time:'02:20', day:1, platform:'2', is_stop:true},
  {code:'NDLS', arr_time:'07:05', dep_time:'', day:2, platform:'4', is_stop:true},
]};
const live = (actual: string) => ({days_schedule:[
  {station_code:'NDLS', sch_arrival_tm:1797587100, sch_departure_tm:1797592500,
   actual_arrival_tm:1797588600, actual_departure_tm:1797594000, departed:false, platform:'3', platform_info:[]},
]});

test('schedule maps to a dated NDLS departure; through-train origin date resolves', () => {
  const dep = callFromSchedule(schedule12952, '2026-12-18', 'NDLS', 'departure', 'MMCT');
  assert.equal(dep.scheduled, '2026-12-18T16:55:00+05:30');
  assert.equal(dep.serviceDate, '2026-12-18');
  assert.equal(dep.platform, '3');
  assert.ok(validCall(dep));
  const arr = callFromSchedule(schedule12951, '2026-12-19', 'NDLS', 'arrival', 'NDLS');
  assert.equal(arr.serviceDate, '2026-12-18');
  assert.equal(arr.scheduled, '2026-12-19T07:05:00+05:30');
  assert.equal(arr.dayOffset, 1);
  assert.ok(validCall(arr));
  assert.throws(() => callFromSchedule(schedule12952, '2026-12-18', 'NDLS', 'arrival', 'NDLS'), /does not arrival/);
});

test('live stop maps to predicted, and departed stop to confirmed', () => {
  const dep = callFromSchedule(schedule12952, '2026-12-18', 'NDLS', 'departure', 'MMCT');
  const now = '2026-12-18T16:00:00+05:30';
  const obs = observationFromLive(dep, live('x'), now)!;
  assert.equal(obs.report.kind, 'time');
  assert.equal(obs.report.status, 'predicted');
  assert.equal(obs.report.time, new Date(1797594000 * 1000).toISOString());
  assert.deepEqual(obs.call, {train:'12952', serviceDate:'2026-12-18', station:'NDLS', stop:0, leg:'departure'});
  const gone = observationFromLive(dep, {days_schedule:[{station_code:'NDLS', actual_arrival_tm:1797588600, actual_departure_tm:1797594000, departed:true, platform:'3'}]}, now)!;
  assert.equal(gone.report.status, 'confirmed');
  assert.equal(observationFromLive(dep, {days_schedule:[]}, now), null);
});

test('resolveLiveTrip + pollLive seed and refresh a live journey without synthetic replay', async () => {
  const realFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (url: string, init: any) => {
    const body = JSON.parse(init.body);
    calls.push(url + ' ' + JSON.stringify(body));
    const json = (v: unknown) => new Response(JSON.stringify(v), {status: 200, headers: {'Content-Type': 'application/json'}});
    if (url.endsWith('/api/v1/train/schedule')) return json(body.train === '12951' ? schedule12951 : schedule12952);
    if (url.endsWith('/api/v1/search/route')) return json({trains: [{number:'12952', from_code:'NDLS'}, {number:'22221', from_code:'NZM'}]});
    if (url.endsWith('/api/v1/train/live/status')) return json(live('x'));
    return new Response('{}', {status: 404});
  }) as typeof fetch;
  try {
    const seed = await resolveLiveTrip({inboundTrain:'12951', inboundDate:'2026-12-19', onwardTrain:'12952', onwardDate:'2026-12-18', destination:'MMCT'});
    assert.equal(seed.configured.inbound.train, '12951');
    assert.deepEqual(seed.candidates.map(c => c.train), []); // 12952 excluded as onward, 22221 wrong station
    const db = new LocalStore(':memory:');
    const row = baseline('live-1', 'private', Date.now(), 1, seed.configured.onward, seed);
    row.phase = 'running'; row.enrolled = true;
    await db.put(row, 0);
    await pollLive(db, async id => { assert.equal(id, 'live-1'); });
    const after = (await db.get('live-1'))!;
    assert.equal(after.live, true);
    assert.ok(after.history.length >= 2);
    assert.ok(after.history.every(o => o.source === 'Loko live status'));
    assert.ok(calls.some(c => c.includes('/train/live/status')));
    db.db.close();
  } finally { globalThis.fetch = realFetch; }
});

import { evaluate } from '../domain/decision.js';
import { ObservationLog } from '../domain/history.js';
import { trip as fixtureTrip } from '../fixtures/ndls.js';
test('any connecting station works, not only NDLS', () => {
  const trip = {...fixtureTrip, inbound:{...fixtureTrip.inbound, station:'CNB'}, onward:{...fixtureTrip.onward, station:'CNB'}};
  const d = evaluate({trip, history:new ObservationLog([]), candidates:[], asOf:'2026-12-18T18:00:00+05:30'});
  assert.notEqual(d.action, 'Correct the journey');
});
