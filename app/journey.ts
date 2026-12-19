import { randomUUID } from 'node:crypto';
import { evaluate, type Decision } from '../domain/decision.js';
import { ObservationLog } from '../domain/history.js';
import { MINUTE, PREDICTION_LIFETIME_MINUTES, millis, type Observation, type StationCall, type Trip } from '../domain/model.js';
import { departures } from './catalog.js';
import { at, events, replaySteps, trip } from '../fixtures/ndls.js';

export interface Alert {
  key: string;
  version: number;
  event: string;
  invocation: string;
  message: string;
  state: 'pending' | 'sending' | 'published' | 'superseded';
  attempts: number;
  lease?: string;
  retryAt?: number;
  publication?: string;
  lastAttemptAt?: number;
  publishedAt?: number;
  lastFailure?: 'before-acceptance' | 'acceptance-unknown';
  recoveredLeases?: number;
}
export interface Journey {
  id: string;
  ownerHash: string;
  rev: number;
  expires: number;
  run: number;
  enrolled: boolean;
  phase: 'ready' | 'running' | 'finished' | 'closed';
  settings?: Trip;
  original?: StationCall;
  preferenceVersion?: number;
  clockActive?: boolean;
  lastEvent?: string;
  outcome?: {value: Outcome; source: 'passenger'; recordedAt: string; durationBand?: string} | null;
  exposures?: {version: number; renderedAt: string}[];
  step: number;
  lastTick: number;
  live?: boolean;
  candidates?: StationCall[];
  history: Observation[];
  decision: Decision;
  trace: { event: string; invocation: string; version: number; asOf: string; assessment?: Decision; tripSettings?: Trip }[];
  outbox: Alert[];
}
export type Outcome = 'original-boarded' | 'backup-boarded' | 'other' | 'unknown';
export const WORK_PAGE = 16;
export interface Store {
  get(id: string): Promise<Journey | undefined>;
  put(row: Journey, expectedRevision: number): Promise<boolean>;
  work(): AsyncIterable<string>;
}
export function hasWork(row: Journey) {
  return row.phase === 'running' || (row.phase === 'finished' && row.clockActive === true) || row.outbox.some(a => a.state === 'pending' || a.state === 'sending');
}
export function settings(row: Journey): Trip {
  return row.settings ?? {...trip, id:row.id};
}
export interface Seed {configured: Omit<Trip,'id'>; candidates: StationCall[]; history: Observation[]; asOf: string}
export function baseline(id: string, ownerHash: string, now: number, run = 1, original = trip.onward, seed?: Seed): Journey {
  const log = new ObservationLog(seed?.history ?? [events.A1, events.B1]);
  const configured = seed ? {...seed.configured, id} : {...trip, id, onward:original, destination:original.destination};
  const candidates = seed?.candidates ?? departures;
  const asOf = seed?.asOf ?? at('18:10');
  const decision = evaluate({trip:configured, history:log, candidates, asOf});
  const event = seed ? 'loko-seed' : 'A1+B1';
  return {id, ownerHash, rev: 1, expires: Math.floor(now / 1000) + 86400, run,
    settings:configured, original, preferenceVersion:1, clockActive:false, lastEvent:event, outcome:null, exposures:[],
    ...(seed && {live:true, candidates}),
    phase: 'ready', enrolled: false, step: 0, lastTick: now, history: log.records(), decision,
    trace: [{event, invocation: 'sample', version: 1, asOf: decision.assessedAt, assessment: decision, tripSettings:configured}], outbox: []};
}
export function candidatesOf(row: Journey): StationCall[] { return row.candidates ?? departures; }
export async function modify(store: Store, id: string, mutate: (row: Journey) => boolean) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await store.get(id);
    if (!row || row.expires <= Date.now() / 1000) return;
    const rev = row.rev;
    if (!mutate(row)) return row;
    row.rev = rev + 1;
    if (await store.put(row, rev)) return row;
  }
  throw new Error('Conditional write contention');
}
export async function reset(store: Store, id: string) {
  return modify(store, id, row => {
    // Live rows reseed from their stored calls; the poller refills observations within a minute.
    const seed: Seed | undefined = row.live ? {configured: settings(row), candidates: row.candidates ?? [], history: [], asOf: new Date().toISOString()} : undefined;
    Object.assign(row, baseline(id, row.ownerHash, Date.now(), row.run + 1, row.original, seed));
    return true;
  });
}
export function view(row: Journey, channel: string) {
  const earlier = row.trace.filter(t => t.assessment && t.version < row.decision.version).at(-1)?.assessment;
  return {firstInstant:row.trace[0]!.asOf, expiresAt:row.expires * 1000,
    previous:earlier ? {action:earlier.action, gapMinutes:earlier.gapMinutes, changedAt:earlier.changedAt} : null,
    id: row.id, run: row.run, enrolled: row.enrolled, phase: row.phase, channel, live: row.live ?? false,
    canResume:row.phase === 'finished' && row.clockActive === undefined,
    original:row.original ?? trip.onward, monitored:settings(row).onward, extraMinutes:settings(row).extraMinutes,
    preferenceVersion:row.preferenceVersion ?? 1,
    outcome:row.outcome ?? null, decision: row.decision, event:row.lastEvent ?? row.trace.at(-1)!.event};
}
export function audit(row: Journey) {
  return {
    id:row.id, run:row.run, phase:row.phase,
    trace:row.trace.map(({assessment, tripSettings: _settings, ...event}) => ({
      ...event, ...(assessment && {storedDecision:{action:assessment.action,
        gapMinutes:assessment.gapMinutes, version:assessment.version, changedAt:assessment.changedAt}})
    })),
    exposures:row.exposures ?? [], outcome:row.outcome ?? null,
    outbox:row.outbox.map(({key,event,version,state,publication,attempts,lastAttemptAt,lastFailure,recoveredLeases,publishedAt}) =>
      ({key,event,version,state,publication,attempts,lastAttemptAt,lastFailure,recoveredLeases,publishedAt}))
  };
}
export type Card = ReturnType<typeof view>;
export function suppressPending(row: Journey) {
  for (const alert of row.outbox) {
    if (alert.state === 'pending' || alert.state === 'sending') alert.state = 'superseded';
  }
}

// All feed, timer and passenger decisions commit through the same revision-checked row.
export function assess(row: Journey, asOf: string, event: string, invocation: string,
                       notify: boolean, targetChanged = false) {
  const previous = row.decision;
  const decision = evaluate({
    trip:settings(row), history:new ObservationLog(row.history), candidates:candidatesOf(row), asOf,
    previous:targetChanged ? {...previous, actionKey:''} : previous
  });
  row.decision = decision;
  row.lastEvent = event;
  const changed = decision.version !== previous.version;
  if (event !== 'freshness' || changed) {
    row.trace.push({event, invocation, version:decision.version, asOf, ...(changed && {assessment:decision}),
      ...(invocation === 'passenger' && {tripSettings:settings(row)})});
  }
  if (!changed) return;
  suppressPending(row);
  if (!notify || !row.enrolled || row.phase === 'closed') return;
  const key = [row.id, row.run, decision.version].join('/');
  const message = [decision.label, decision.action, decision.reason,
    decision.backup && ('Check ' + decision.backup.departure + ' · ' + decision.backup.basis + ' · seats unknown'),
    'As of ' + asOf, 'Decision ' + key, 'Event ' + event].filter(Boolean).join('\n');
  row.outbox.push({key, version:decision.version, event, invocation, message, state:'pending', attempts:0});
}

// Trusted feed boundary. The scheduled reader supplies the ingestion instant;
// reported source time still determines the projection, including after a CAS retry.
export function applyBatch(row: Journey, records: readonly Observation[], asOf: string, invocation: string) {
  if (row.phase === 'closed') return;
  const history = new ObservationLog(row.history);
  for (const item of records) history.append({...item, ingestedAt:asOf});
  row.history = history.records();
  const clock = millis(asOf) < millis(row.decision.assessedAt) ? row.decision.assessedAt : asOf;
  assess(row,clock,records.map(r => r.id).join('+') || 'freshness',invocation,true);
}

export async function advance(store: Store, id: string, slot: number, invocation: string) {
  return modify(store, id, row => {
    if (row.live) return false;
    const followingClock = row.phase === 'finished' && row.clockActive;
    if ((!followingClock && row.phase !== 'running') || slot <= row.lastTick) return false;
    const step = replaySteps[row.step + 1];
    const asOf = step ? at(step.clock) : new Date(millis(row.decision.assessedAt) + MINUTE).toISOString();
    if (step) row.step++;
    row.lastTick = slot;
    if (row.step >= 3) row.phase = 'finished';
    applyBatch(row,step?.events.map(id => events[id]) ?? [],asOf,invocation);
    // Even a silent feed must expire. Stop scheduling once all fixture predictions have expired.
    row.clockActive = row.phase === 'finished' && row.history.some(o => o.report.status === 'predicted' &&
      millis(asOf) - millis(o.sourceAt) < PREDICTION_LIFETIME_MINUTES * MINUTE);
    return true;
  });
}

// The scheduler slot is stable across redelivery; request IDs are for correlation only.
export async function scheduled(store: Store, slot: number, invocation: string, dispatch: (id: string) => Promise<void>) {
  if (!Number.isFinite(slot) || !invocation) throw new Error('Missing scheduled instant or invocation');
  let failed = false;
  for await (const id of store.work()) {
    try {
      const row = await advance(store, id, slot, invocation);
      if (row?.outbox.some(a => a.state === 'pending' || a.state === 'sending')) await dispatch(id);
    } catch { failed = true; }
  }
  if (failed) throw new Error('Scheduled page had failed trips; eligible work will retry');
}
export class BeforeAcceptance extends Error {}
type Publisher = (alert: Alert, stillCurrent: () => Promise<boolean>) => Promise<string | undefined>;
export async function deliver(store: Store, id: string, publish: Publisher) {
  const lease = randomUUID();
  const claimed = await modify(store, id, row => {
    const alert = row.outbox.find(a => a.version === row.decision.version &&
      (a.state === 'pending' || a.state === 'sending') && (a.retryAt ?? 0) <= Date.now());
    if (row.phase === 'closed' || !row.enrolled || !alert) return false;
    if (alert.state === 'sending') alert.recoveredLeases = (alert.recoveredLeases ?? 0) + 1;
    alert.lastAttemptAt = Date.now();
    Object.assign(alert, {state: 'sending', lease, retryAt: Date.now() + 60000, attempts: alert.attempts + 1});
    return true;
  });
  const alert = claimed?.outbox.find(a => a.lease === lease && a.state === 'sending');
  if (!alert) return;
  const stillCurrent = async () => {
    const current = await store.get(id);
    return !!current && current.expires > Date.now()/1000 && current.enrolled && current.phase !== 'closed' &&
      current.outbox.some(a => a.lease === lease && a.state === 'sending' &&
        a.version === current.decision.version && (a.retryAt ?? 0) > Date.now());
  };
  if (!await stillCurrent()) return;
  let publication: string | undefined;
  try {
    publication = await publish(alert, stillCurrent);
  } catch (error) {
    await modify(store, id, row => {
      const a = row.outbox.find(a => a.lease === lease && a.state === 'sending');
      if (!a) return false;
      a.lastFailure = error instanceof BeforeAcceptance ? 'before-acceptance' : 'acceptance-unknown';
      if (error instanceof BeforeAcceptance) {
        a.state = 'pending';
        a.retryAt = Date.now() + 5000;
        delete a.lease;
      }
      return true;
    });
    throw error;
  }
  if (!publication) return;
  await modify(store, id, row => {
    const done = row.outbox.find(a => a.key === alert.key && a.lease === lease);
    if (!done) return false;
    done.publication = publication;
    done.publishedAt = Date.now();
    if (done.state === 'sending') done.state = 'published';
    delete done.lease;
    delete done.retryAt;
    return true;
  });
}
