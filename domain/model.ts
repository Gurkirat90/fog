// Dated rail identities are independent of the local date at an intermediate stop.
export interface Service {
  train: string;
  serviceDate: string; // Origin operating date, YYYY-MM-DD in Asia/Kolkata
}
export interface CallRef extends Service {
  station: string;
  stop: number;
  leg: 'arrival' | 'departure';
}
export interface StationCall extends CallRef {
  destination: string;
  scheduled: string;
  dayOffset: number; // Station call day relative to serviceDate
  platform: string | null;
}
export type Report =
  | { kind: 'time'; status: 'scheduled' | 'predicted' | 'confirmed'; time: string | null; platform: string | null }
  | { kind: 'change'; status: 'confirmed'; change: 'cancelled' | 'departed' | 'running' };

export interface Observation {
  id: string;
  call: CallRef;
  revision: number;
  source: string;
  sourceAt: string;
  ingestedAt: string;
  report: Report;
}
export interface Trip {
  id: string;
  inbound: StationCall;
  onward: StationCall;
  bookedOnward?: Service; // Present when the passenger monitors a different onward service
  destination: string;
  extraMinutes: number;
  boarding: 'still-inbound' | 'unknown' | 'boarded';
  ended: boolean;
  backupUntil: string; // Inclusive search deadline from the dated demo itinerary
}

export const PREDICTION_LIFETIME_MINUTES = 10;
export const MINUTE = 60_000;
export const DEMO = 'Demo journey' as const;
export const ZONE = 'Asia/Kolkata' as const;
export function millis(instant: string | null): number {
  if (typeof instant !== 'string') return NaN;
  // Require an offset and a real calendar date. Date.parse alone normalises Feb 30.
  const parts = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(instant);
  if (!parts || !validDate(parts[1]!)) return NaN;
  return Date.parse(instant);
}
function validDate(date: string): boolean {
  const midnight = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(midnight) && new Date(midnight).toISOString().slice(0, 10) === date;
}
const display = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE, dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23'
});
export function displayIST(instant: string): string {
  return display.format(millis(instant)) + ' IST';
}
export function key(call: CallRef): string {
  return JSON.stringify([call.train, call.serviceDate, call.station, call.stop, call.leg]);
}
export function sameService(a: Service, b: Service): boolean {
  return a.train === b.train && a.serviceDate === b.serviceDate;
}
export function validCall(call: StationCall): boolean {
  const scheduled = millis(call.scheduled);
  const originMidnight = millis(call.serviceDate + 'T00:00:00+05:30');
  return !!(call.station && call.train && call.destination) &&
    Number.isInteger(call.stop) && call.stop >= 0 &&
    Number.isInteger(call.dayOffset) && call.dayOffset >= 0 &&
    Math.floor((scheduled - originMidnight) / (24 * 60 * MINUTE)) === call.dayOffset;
}
