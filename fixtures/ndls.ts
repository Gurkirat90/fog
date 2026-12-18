// Hand-labelled before implementing the evaluator. Times are synthetic IST.
export const replaySteps = [
  { clock: '18:10', events: ['A1', 'B1'], action: 'Keep the original plan', gap: 28, version: 1, warnings: 0 },
  { clock: '18:11', events: ['A2'], action: 'Prepare the backup now', gap: 8, version: 2, warnings: 1 },
  { clock: '18:12', events: ['A2'], action: 'Prepare the backup now', gap: 8, version: 2, warnings: 1 },
  { clock: '18:13', events: ['B2'], action: 'Keep the original plan', gap: 28, version: 3, warnings: 1 },
  { clock: '18:14', events: ['B-late'], action: 'Keep the original plan', gap: 28, version: 3, warnings: 1 }
] as const;

import type { Observation, StationCall, Trip } from '../domain/model.js';

export const date = '2026-12-18';
export const at = (hm: string, day = date) => day + 'T' + hm + ':00+05:30';
export const inbound: StationCall = {
  serviceDate: date, train: 'A', station: 'NDLS', stop: 2, leg: 'arrival',
  destination: 'NDLS', scheduled: at('18:12'), dayOffset: 0, platform: '1'
};
export const onward: StationCall = {
  ...inbound, train: 'B', stop: 1, leg: 'departure', destination: 'DEMO-EAST',
  scheduled: at('18:40'), platform: '2'
};
export const backup: StationCall = {...onward, train: 'C', scheduled: at('19:25')};
export const trip: Trip = {
  id: 'demo-trip', inbound, onward, destination: 'DEMO-EAST', ended: false,
  boarding: 'still-inbound', extraMinutes: 0, backupUntil: at('23:59')
};
export function prediction(id: string, call: StationCall, hm: string, source: string): Observation {
  return {
    id, call, revision: 0, source: 'Synthetic winter replay', sourceAt: at(source), ingestedAt: at(source),
    report: {kind: 'time', status: 'predicted', time: at(hm), platform: call.platform}
  };
}
export const events = {
  A1: prediction('A1', inbound, '18:12', '18:10'),
  B1: prediction('B1', onward, '18:40', '18:10'),
  A2: prediction('A2', inbound, '18:32', '18:11'),
  B2: prediction('B2', onward, '19:00', '18:13'),
  'B-late': {...prediction('B-late', onward, '18:39', '18:12'), ingestedAt: at('18:14')}
};
export function change(call: StationCall, state: 'cancelled' | 'departed' | 'running', source = '18:10'): Observation {
  return {
    ...prediction(call.train + '-' + state, call, '18:40', source),
    report: {kind: 'change', status: 'confirmed', change: state}
  };
}
