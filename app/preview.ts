import { evaluate } from '../domain/decision.js';
import { ObservationLog } from '../domain/history.js';
import { millis } from '../domain/model.js';
import { trip } from '../fixtures/ndls.js';
import { ApiError, conflict, fields, invalid } from './catalog.js';
import { candidatesOf, type Journey } from './journey.js';

export function preview(row: Journey, body: unknown) {
  const {tripId,run,asOf,extraMinutes} = fields(body,['tripId','run','asOf','extraMinutes']);
  if (tripId !== row.id) throw new ApiError(403,'trip_scope','This journey belongs to a different session');
  if (run !== row.run) conflict('Journey changed. Return to current status');
  if (typeof asOf !== 'string' || !Number.isFinite(millis(asOf)) ||
      millis(asOf) < millis(row.trace[0]!.asOf) || millis(asOf) > millis(row.decision.assessedAt))
    invalid('Choose an instant in the recorded journey');
  if (typeof extraMinutes !== 'number' || !Number.isSafeInteger(extraMinutes + 24) ||
      !Number.isInteger(extraMinutes) || extraMinutes < 0) invalid('Invalid extra walking time');
  const known = row.trace.filter(t => millis(t.asOf) <= millis(asOf));
  const prior = known.filter(t => t.assessment).at(-1)!.assessment!;
  // Legacy runs recorded decision snapshots before trip-setting snapshots were added.
  const recorded = known.filter(t => t.tripSettings).at(-1);
  const configuration = recorded?.tripSettings ??
    {...trip,id:row.id,inbound:prior.legs.inbound.call,onward:prior.legs.onward.call,
      bookedOnward:row.original ?? trip.onward,ended:prior.action === 'Journey complete',
      boarding:prior.action === 'Did you board?' ? 'unknown' as const : 'still-inbound' as const};
  return evaluate({trip:{...configuration,extraMinutes}, history:new ObservationLog(row.history),
    candidates:candidatesOf(row), asOf});
}
