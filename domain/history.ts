import { key, millis } from './model.js';
import type { CallRef, Observation, Report } from './model.js';

export type TimeObservation = Observation & { report: Extract<Report, {kind: 'time'}> };
export type ChangeObservation = Observation & { report: Extract<Report, {kind: 'change'}> };

function newer(a: Observation, b: Observation): boolean {
  const delta = millis(a.sourceAt) - millis(b.sourceAt) || a.revision - b.revision;
  return delta ? delta > 0 : a.id > b.id;
}
function identity(o: Observation): string {
  const r = o.report;
  return JSON.stringify([key(o.call), o.source, millis(o.sourceAt), o.revision, r.kind, r.status,
    ...(r.kind === 'change' ? [r.change] : [r.time, r.platform])]);
}

// Append-only logical history. Serialised records can be loaded in any order.
export class ObservationLog {
  readonly #events = new Map<string, Observation>();

  constructor(records: readonly Observation[] = []) {
    for (const record of records) this.append(record);
  }

  append(event: Observation): void {
    const source = millis(event.sourceAt);
    const ingested = millis(event.ingestedAt);
    if (!event.id || !event.source.trim() || !Number.isSafeInteger(event.revision) || event.revision < 0 ||
        !Number.isFinite(source) || !Number.isFinite(ingested) || source > ingested) {
      throw new RangeError('Invalid event identity, revision or source/ingestion instant');
    }
    const r = event.report;
    if (r?.kind === 'time') {
      if (!['scheduled', 'predicted', 'confirmed'].includes(r.status) ||
          (r.time !== null && typeof r.time !== 'string') ||
          (r.platform !== null && typeof r.platform !== 'string')) {
        throw new RangeError('Invalid time report');
      }
    } else if (r?.kind !== 'change' || r.status !== 'confirmed' ||
        !['cancelled', 'departed', 'running'].includes(r.change) ||
        (r.change === 'departed' && event.call.leg !== 'departure')) {
      throw new RangeError('Invalid confirmed change');
    }
    const prior = this.#events.get(event.id);
    if (prior) {
      if (identity(event) !== identity(prior)) throw new Error('Conflicting payload for event ID ' + event.id);
      if (millis(prior.ingestedAt) <= ingested) return;
    }
    this.#events.set(event.id, structuredClone(event));
  }

  records(): Observation[] {
    return structuredClone([...this.#events.values()]);
  }

  at(call: CallRef, clock: number) {
    let time: TimeObservation | null = null;
    let change: ChangeObservation | null = null;
    const wanted = key(call);
    for (const event of this.#events.values()) {
      if (millis(event.ingestedAt) > clock || key(event.call) !== wanted) continue;
      if (event.report.kind === 'change') {
        if (!change || newer(event, change)) change = event as ChangeObservation;
      } else {
        // A forecast cannot erase an actual. Same-class reports use the source ordering.
        const actual = event.report.status === 'confirmed';
        const previousActual = time?.report.status === 'confirmed';
        if (!time || (actual !== previousActual ? actual : newer(event, time))) time = event as TimeObservation;
      }
    }
    return structuredClone({time, change});
  }
}
