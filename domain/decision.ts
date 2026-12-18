import { DEMO, MINUTE, PREDICTION_LIFETIME_MINUTES, ZONE, key, millis, sameService, validCall } from './model.js';
import type { StationCall, Trip } from './model.js';
import { ObservationLog } from './history.js';

export type Action = 'Journey complete' | 'Correct the journey' | 'Check a later service' |
  'Did you board?' | 'Verify the named train' | 'Keep the original plan' |
  'Keep the booking and check a backup' | 'Prepare the backup now' |
  'Keep monitoring the selected backup' | 'Check a later backup';

function evidence(call: StationCall, log: ObservationLog, now: number) {
  const {time, change} = log.at(call, now);
  const status = time?.report.status ?? 'scheduled';
  const instant = time ? time.report.time : call.scheduled;
  const value = millis(instant);
  const age = time ? (now - millis(time.sourceAt)) / MINUTE : null;
  let issue: string | null = null;
  if (!validCall(call) || !Number.isFinite(value) || value < millis(call.serviceDate + 'T00:00:00+05:30')) {
    issue = 'invalid or missing time';
  } else if (status === 'confirmed' && value > millis(time!.sourceAt)) {
    issue = 'actual time after its report';
  } else if (status === 'scheduled') {
    issue = 'timetable only';
  } else if (status === 'predicted' && age! >= PREDICTION_LIFETIME_MINUTES) {
    issue = 'report expired';
  } else if (status === 'predicted' && value < now) {
    issue = 'prediction already passed';
  }
  return {
    call, instant, status, source: time?.source ?? 'Synthetic winter timetable',
    eventId: time?.id ?? null, sourceAt: time?.sourceAt ?? null, ingestedAt: time?.ingestedAt ?? null,
    ageMinutes: age, platform: (time ? time.report.platform : call.platform)?.trim() || null,
    issue, change, changeAgeMinutes: change ? (now - millis(change.sourceAt)) / MINUTE : null
  };
}
type Evidence = ReturnType<typeof evidence>;

function allowanceFor(a: Evidence, b: Evidence, extra: number) {
  if (!Number.isSafeInteger(extra) || extra < 0 || !Number.isSafeInteger(extra + 24)) return null;
  const unknown = !a.platform || !b.platform;
  return {
    station: a.call.station, platforms: [a.platform, b.platform], extraMinutes: extra,
    min: 12 + extra, max: (unknown ? 24 : 18) + extra,
    assumption: unknown ? 'Estimated station default' : 'Estimated known platform transfer',
    version: 'NDLS-demo-v1'
  };
}
type Allowance = NonNullable<ReturnType<typeof allowanceFor>>;
function departed(e: Evidence) {
  return e.change?.report.change === 'departed' ||
    (e.call.leg === 'departure' && e.status === 'confirmed' && !e.issue);
}

interface Backup {
  call: StationCall;
  departure: string;
  evidence: Evidence;
  basis: 'verified' | 'scheduled to verify';
  seats: 'unknown';
  earliestBoarding: string;
  allowance: Allowance;
}
function rankBackups(trip: Trip, calls: readonly StationCall[], log: ObservationLog, now: number,
                     inbound: Evidence, onward: Evidence): Backup[] {
  const eligible: Backup[] = [];
  const until = millis(trip.backupUntil);
  if (inbound.issue || !Number.isFinite(until)) return eligible;
  // A confirmed departure makes any future forecast for that train obsolete.
  let originalTime = millis(trip.onward.scheduled);
  if (departed(onward)) originalTime = now;
  else if (!onward.issue && onward.change?.report.change !== 'cancelled') originalTime = millis(onward.instant);
  for (const call of calls) {
    if (call.station !== trip.inbound.station || call.destination !== trip.destination ||
        call.leg !== 'departure' || sameService(call, trip.onward) || sameService(call, trip.inbound) ||
        (trip.bookedOnward && sameService(call, trip.bookedOnward)) || !validCall(call)) continue;
    const e = evidence(call, log, now);
    if (e.change?.report.change === 'cancelled' || departed(e) || (e.issue && e.issue !== 'timetable only')) continue;
    const allowance = allowanceFor(inbound, e, trip.extraMinutes);
    if (!allowance) continue;
    const first = millis(inbound.instant) + allowance.max * MINUTE;
    const departure = millis(e.instant);
    if (departure <= now || departure < first || departure <= originalTime || departure > until) continue;
    eligible.push({
      call, departure: e.instant!, evidence: e, basis: e.issue ? 'scheduled to verify' : 'verified',
      seats: 'unknown', earliestBoarding: new Date(first).toISOString(), allowance
    });
  }
  return eligible.sort((a, b) => {
    if (a.basis !== b.basis) return a.basis === 'verified' ? -1 : 1;
    const delta = millis(a.departure) - millis(b.departure);
    if (delta) return delta;
    const left = key(a.call);
    const right = key(b.call);
    if (left === right) return 0;
    return left < right ? -1 : 1;
  });
}

interface DecisionState {
  tripId: string;
  version: number;
  changedAt: string;
  actionKey: string;
  backup?: Backup | null;
}
export interface Decision extends DecisionState {
  label: typeof DEMO;
  zone: typeof ZONE;
  assessedAt: string;
  action: Action;
  reason: string;
  gapMinutes: number | null;
  allowance: Allowance | null;
  legs: { inbound: Evidence; onward: Evidence };
  uncertainty: string[];
  backup: Backup | null;
  noBackupReason: string | null;
  enquiry: boolean;
}
export interface DecisionInput {
  trip: Trip;
  history: ObservationLog;
  candidates: readonly StationCall[];
  asOf: string;
  previous?: DecisionState; // Omit for an independent preview or first assessment.
}

export function evaluate({trip, history, candidates, asOf, previous}: DecisionInput): Decision {
  const now = millis(asOf);
  if (!Number.isFinite(now)) throw new RangeError('Provide an explicit clock instant with UTC offset');
  if (previous && (previous.tripId !== trip.id || millis(previous.changedAt) > now)) {
    throw new RangeError('Previous decision must belong to this trip at or before the evaluation');
  }
  const a = evidence(trip.inbound, history, now);
  const b = evidence(trip.onward, history, now);
  const allowance = allowanceFor(a, b, trip.extraMinutes);
  const uncertainty: string[] = [];
  if (allowance && (!a.platform || !b.platform)) uncertainty.push('Unknown platform; station default');
  const issues = [a, b].filter(e => e.issue);
  for (const leg of issues) uncertainty.push(leg.call.train + ': ' + leg.issue);
  let action: Action;
  let reason: string;
  let gap: number | null = null;
  let checkBackup = false;
  let enquiry = false;

  if (trip.ended || trip.boarding === 'boarded') {
    action = 'Journey complete';
    reason = trip.ended ? 'Passenger ended monitoring' : 'Passenger confirmed boarding';
  } else if (!validCall(trip.inbound) || !validCall(trip.onward) ||
      trip.inbound.station !== 'NDLS' || trip.onward.station !== trip.inbound.station ||
      trip.inbound.leg !== 'arrival' || trip.onward.leg !== 'departure' ||
      sameService(trip.inbound, trip.onward) || trip.onward.destination !== trip.destination) {
    action = 'Correct the journey';
    reason = 'Choose two distinct dated services connecting at NDLS to the requested destination';
  } else if (b.change?.report.change === 'cancelled' || (departed(b) && trip.boarding === 'still-inbound')) {
    action = 'Check a later service';
    reason = b.change?.report.change === 'cancelled' ? 'Onward cancellation confirmed' : 'Onward departure confirmed while still inbound';
    checkBackup = true;
  } else if (departed(b)) {
    action = 'Did you board?';
    reason = 'Onward departure confirmed; boarding unknown';
  } else if (a.change?.report.change === 'cancelled') {
    action = 'Verify the named train';
    reason = trip.inbound.train + ': inbound cancellation confirmed';
    enquiry = true;
  } else if (issues.length) {
    action = 'Verify the named train';
    reason = issues.map(e => e.call.train + ': ' + e.issue).join(', ');
    enquiry = true;
  } else if (!allowance) {
    action = 'Correct the journey';
    reason = 'Provide a nonnegative whole-minute extra transfer allowance';
  } else {
    gap = (millis(b.instant) - millis(a.instant)) / MINUTE;
    const onBackup = trip.bookedOnward && !sameService(trip.bookedOnward,trip.onward);
    if (gap > allowance.max) {
      action = onBackup ? 'Keep monitoring the selected backup' : 'Keep the original plan';
      reason = (gap - allowance.max) + ' minutes beyond the upper allowance';
    } else if (gap >= allowance.min) {
      action = onBackup ? 'Check a later backup' : 'Keep the booking and check a backup';
      reason = 'Available gap is within the inclusive transfer range';
      checkBackup = true;
    } else {
      action = 'Prepare the backup now';
      reason = (allowance.min - gap) + '–' + (allowance.max - gap) + ' minutes short of the transfer allowance';
      checkBackup = true;
    }
  }

  let backup: Backup | null = null;
  let noBackupReason: string | null = 'No shortlist needed for this action';
  if (checkBackup) {
    if (a.issue || a.change?.report.change === 'cancelled') {
      noBackupReason = 'Reliable inbound arrival needed to check reachability';
    } else {
      backup = rankBackups(trip, candidates, history, now, a, b)[0] ?? null;
      noBackupReason = backup ? null : 'No eligible later departure in the journey search window';
    }
    if (backup) uncertainty.push('Seat availability unknown');
    if (backup?.basis === 'scheduled to verify') uncertainty.push('Backup from synthetic timetable only');
    enquiry = !backup || backup.basis === 'scheduled to verify';
  }
  const parts = [action, action === 'Verify the named train' ? reason : null, backup && key(backup.call), backup?.basis ?? null];
  const priorFormat = JSON.stringify(parts);
  const departureMinute = backup && Math.floor(millis(backup.departure) / MINUTE);
  const actionKey = backup ? JSON.stringify([...parts, departureMinute]) : priorFormat;
  // Stage 3 decisions did not encode the backup departure minute in their key.
  const unchanged = previous?.actionKey === actionKey || (previous?.actionKey === priorFormat &&
    !!previous.backup && Math.floor(millis(previous.backup.departure) / MINUTE) === departureMinute);
  return {
    tripId: trip.id, label: DEMO, zone: ZONE, assessedAt: asOf, action, reason, gapMinutes: gap,
    allowance, legs: {inbound: a, onward: b}, uncertainty, backup, noBackupReason, enquiry,
    actionKey, version: unchanged ? previous.version : (previous?.version ?? 0) + 1,
    changedAt: unchanged ? previous.changedAt : asOf
  };
}
