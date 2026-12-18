import type { Action, DecisionInput } from '../domain/decision.js';
import { ObservationLog } from '../domain/history.js';
import type { Observation } from '../domain/model.js';
import { at, backup, change, events, inbound, onward, prediction, trip } from './ndls.js';

export interface Expected {
  action: Action;
  gap: number | null;
  range?: [number, number];
  backup: string | null;
  basis?: string;
  reason?: string;
}
export interface Scenario {
  id: string;
  input: DecisionInput;
  expected: Expected;
}
const prepare = 'Prepare the backup now';
const tight = 'Keep the booking and check a backup';
const verify = 'Verify the named train';
const main: Expected = {action: prepare, gap: 8, range: [12, 18], backup: 'C', basis: 'scheduled to verify'};
const baseEvents = [events.A2, events.B1];
function scenario(id: string, expected: Expected, records: Observation[] = baseEvents,
                  overrides: Partial<Omit<DecisionInput, 'history'>> = {}): Scenario {
  return {id, expected, input: {trip, candidates: [backup], asOf: at('18:11'),
    ...overrides, history: new ObservationLog(records)}};
}
const unknownPlatform = {...inbound, platform: null};
const night = {...inbound, scheduled: at('23:35')};
const nightB = {...onward, scheduled: at('23:53')};
const midnight = {...backup, scheduled: at('00:03', '2026-12-19'), dayOffset: 1};
const verified = {...backup, train: 'D', scheduled: at('19:26')};
const badOptions = [
  onward, {...backup, station: 'DLI'}, {...backup, destination: 'ELSEWHERE'},
  {...backup, serviceDate: '2026-12-19'}, {...backup, scheduled: at('19:25', '2026-12-19'), dayOffset: 1},
  {...backup, train: 'too-early', scheduled: at('18:49')},
  {...backup, train: 'cancelled'}, {...backup, train: 'departed'}
];

export const scenarios: Scenario[] = [
  scenario('eight-minute-gap', {...main, reason: '4–10 minutes short of the transfer allowance'}),
  scenario('lower-bound', {...main, action: tight, gap: 12}, [events.A2, prediction('B', onward, '18:44', '18:10')]),
  scenario('upper-bound', {...main, action: tight, gap: 18}, [events.A2, prediction('B', onward, '18:50', '18:10')]),
  scenario('onward-delayed-only', {action: 'Keep the original plan', gap: 28, backup: null},
    [events.A2, prediction('B', onward, '19:00', '18:10')]),
  scenario('extra-five', {...main, action: prepare, gap: 15, range: [17, 23]},
    [events.A2, prediction('B', onward, '18:47', '18:10')], {trip: {...trip, extraMinutes: 5}}),
  scenario('unknown-platform', {...main, action: tight, gap: 20, range: [12, 24]},
    [prediction('A', unknownPlatform, '18:32', '18:11'), prediction('B', onward, '18:52', '18:10')]),
  scenario('just-before-expiry', main, baseEvents, {asOf: '2026-12-18T18:19:59.999+05:30'}),
  scenario('at-expiry', {action: verify, gap: null, backup: null, reason: 'B: report expired'},
    baseEvents, {asOf: at('18:20')}),
  scenario('just-after-expiry', {action: verify, gap: null, backup: null, reason: 'B: report expired'},
    baseEvents, {asOf: '2026-12-18T18:20:00.001+05:30'}),
  scenario('missing-inbound', {action: verify, gap: null, backup: null, reason: 'A: timetable only'}, [events.B1]),
  scenario('cancelled-over-old-forecast', {action: 'Check a later service', gap: null, backup: 'C'},
    [events.A2, prediction('old-B', onward, '18:40', '17:56'), change(onward, 'cancelled', '17:55')]),
  scenario('departed-unknown-boarding', {action: 'Did you board?', gap: null, backup: null},
    [...baseEvents, change(onward, 'departed')], {trip: {...trip, boarding: 'unknown'}}),
  scenario('departed-still-inbound', {action: 'Check a later service', gap: null, backup: 'C'},
    [...baseEvents, change(onward, 'departed')]),
  scenario('departed-over-future-forecast', {action: 'Check a later service', gap: null, backup: 'C'},
    [events.A2, prediction('obsolete-B', onward, '19:45', '18:09'), change(onward, 'departed')]),
  scenario('completed-over-cancellation', {action: 'Journey complete', gap: null, backup: null},
    [...baseEvents, change(onward, 'cancelled')], {trip: {...trip, boarding: 'boarded'}}),
  scenario('different-delhi-terminal', {action: 'Correct the journey', gap: null, backup: null},
    baseEvents, {trip: {...trip, onward: {...onward, station: 'DLI'}}}),
  scenario('midnight-exactly-reachable', {action: prepare, gap: 8, backup: 'C', basis: 'scheduled to verify'},
    [prediction('night-A', night, '23:45', '23:30'), prediction('night-B', nightB, '23:53', '23:30')],
    {asOf: at('23:31'), trip: {...trip, inbound: night, onward: nightB, backupUntil: at('00:30', '2026-12-19')},
      candidates: [midnight]}),
  scenario('no-eligible-backup', {...main, backup: null, basis: undefined}, [...baseEvents,
    change({...backup, train: 'cancelled'}, 'cancelled'), change({...backup, train: 'departed'}, 'departed')],
    {candidates: badOptions}),
  scenario('fresh-verified-first', {...main, backup: 'D', basis: 'verified'},
    [...baseEvents, prediction('D', verified, '19:26', '18:11')], {candidates: [backup, verified]}),
  scenario('candidate-specific-walk', {...main}, baseEvents,
    {candidates: [{...backup, train: 'too-far', scheduled: at('18:53'), platform: null}, backup]}),
  scenario('stale-backup-excluded', main, [...baseEvents, prediction('D', verified, '19:26', '18:01')],
    {candidates: [verified, backup]})
];
