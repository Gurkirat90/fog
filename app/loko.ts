import { millis, type Observation, type StationCall, type Trip } from '../domain/model.js';
import { ApiError } from './catalog.js';
import { applyBatch, deliver, modify, settings, type Journey, type Store } from './journey.js';

const BASE = process.env.LOKO_BASE_URL ?? 'https://lokox.devh.in';
const SOURCE = 'Loko live status';

async function post(path: string, body: unknown): Promise<Record<string, any>> {
  const res = await fetch(BASE + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  if (!res.ok) throw new ApiError(502, 'live_unavailable', 'Live train data unavailable (' + res.status + ')');
  return res.json() as Promise<Record<string, any>>;
}
const ist = (date: string, days: number) => {
  const d = new Date(millis(date + 'T00:00:00+05:30')! + days * 86_400_000);
  return d.toLocaleDateString('en-CA', {timeZone:'Asia/Kolkata'});
};
const atTime = (serviceDate: string, day: number, hm: string) => ist(serviceDate, day - 1) + 'T' + hm + ':00+05:30';

export function callFromSchedule(schedule: any, serviceDate: string, station: string, leg: 'arrival' | 'departure', destination: string): StationCall {
  const stops: any[] = schedule?.stations ?? [];
  const stop = stops.find((s: any) => s.code === station);
  const hm = stop?.[leg === 'arrival' ? 'arr_time' : 'dep_time'];
  if (!stop || !hm) throw new ApiError(422, 'unsupported_service', 'Train does not ' + leg + ' at ' + station + ' on that service');
  const originDate = ist(serviceDate, -(stop.day - 1));
  return {
    train: String(schedule.train_number ?? ''), serviceDate: originDate, station, stop: stops.indexOf(stop),
    leg, destination, scheduled: atTime(originDate, stop.day, hm), dayOffset: stop.day - 1,
    platform: stop.platform ? String(stop.platform) : null,
  };
}

export function observationFromLive(call: StationCall, live: any, sourceAt: string): Observation | null {
  const stop = (live?.days_schedule ?? []).find((s: any) => s.station_code === call.station);
  if (!stop) return null;
  const tm = call.leg === 'arrival' ? (stop.actual_arrival_tm ?? stop.sch_arrival_tm) : (stop.actual_departure_tm ?? stop.sch_departure_tm);
  if (!tm) return null;
  const platform = stop.platform ?? stop.platform_info?.[0]?.platform_number ?? call.platform ?? null;
  return {
    id: 'loko-' + call.train + '-' + call.station + '-' + call.leg + '-' + millis(sourceAt),
    call: {train: call.train, serviceDate: call.serviceDate, station: call.station, stop: call.stop, leg: call.leg},
    revision: 0, source: SOURCE, sourceAt, ingestedAt: sourceAt,
    report: {kind: 'time', status: stop.departed ? 'confirmed' : 'predicted',
      time: new Date(tm * 1000).toISOString(), platform: platform ? String(platform) : null},
  };
}

async function liveObs(call: StationCall, sourceAt: string): Promise<Observation | null> {
  try {
    const live = await post('/api/v1/train/live/status', {train_number: call.train, date: call.serviceDate, provider: 'wimt'});
    return observationFromLive(call, live, sourceAt);
  } catch { return null; }
}
function scheduledObs(call: StationCall, sourceAt: string): Observation {
  return {
    id: 'loko-sched-' + call.train + '-' + call.leg + '-' + millis(sourceAt),
    call: {train: call.train, serviceDate: call.serviceDate, station: call.station, stop: call.stop, leg: call.leg},
    revision: 0, source: SOURCE, sourceAt, ingestedAt: sourceAt,
    report: {kind: 'time', status: 'scheduled', time: call.scheduled, platform: call.platform},
  };
}

export async function resolveLiveTrip(input: {inboundTrain: string; inboundDate: string; onwardTrain: string; onwardDate: string; destination: string; station?: string}) {
  const station = input.station ?? 'NDLS';
  const destination = input.destination.toUpperCase();
  const [inSched, onSched] = await Promise.all([
    post('/api/v1/train/schedule', {train: input.inboundTrain}),
    post('/api/v1/train/schedule', {train: input.onwardTrain}),
  ]);
  const inbound = callFromSchedule(inSched, input.inboundDate, station, 'arrival', station);
  // onwardDate is the date the passenger travels from the interchange; schedule day offsets resolve origin date inside callFromSchedule.
  const onward = callFromSchedule(onSched, input.onwardDate, station, 'departure', destination);
  if (inbound.train === onward.train && inbound.serviceDate === onward.serviceDate)
    throw new ApiError(422, 'unsupported_service', 'Inbound and onward must be different trains');
  const route = await post('/api/v1/search/route', {from: station, to: destination, date: input.onwardDate}).catch(() => null);
  const candidates: StationCall[] = [];
  for (const t of ((route as any)?.trains ?? []).slice(0, 12)) {
    if (candidates.length >= 6) break;
    if (!t.number || t.number === onward.train || t.from_code !== station) continue;
    try {
      const sched = await post('/api/v1/train/schedule', {train: t.number});
      candidates.push(callFromSchedule(sched, input.onwardDate, station, 'departure', destination));
    } catch { /* offered in search but no departure call at the connecting station; skip */ }
  }
  const now = new Date().toISOString();
  const seed = await Promise.all([liveObs(inbound, now), liveObs(onward, now)]);
  const history = [seed[0] ?? scheduledObs(inbound, now), seed[1] ?? scheduledObs(onward, now)];
  const configured: Omit<Trip, 'id'> = {
    inbound, onward, destination, extraMinutes: 0, boarding: 'still-inbound', ended: false,
    backupUntil: new Date(millis(onward.scheduled)! + 12 * 3_600_000).toISOString(),
  };
  return {configured, candidates, history, asOf: now};
}

export async function pollLive(store: Store, dispatch: (id: string) => Promise<void>) {
  for await (const id of store.work()) {
    try {
      const row = await store.get(id);
      if (!row?.live || row.phase === 'closed') continue;
      const trip = settings(row);
      const now = new Date().toISOString();
      const [a, b] = await Promise.all([liveObs(trip.inbound, now), liveObs(trip.onward, now)]);
      const records = [a, b].filter(Boolean) as Observation[];
      if (!records.length) continue;
      const updated = await modify(store, id, r => { applyBatch(r, records, now, 'loko-poll'); return true; });
      if (updated?.outbox.some(x => x.state === 'pending' || x.state === 'sending')) await dispatch(id);
    } catch { console.error('Loko poll failed for a journey; will retry'); }
  }
}
export { deliver };
export type { Journey };
