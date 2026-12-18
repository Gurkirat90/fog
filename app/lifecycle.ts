import { sameService } from '../domain/model.js';
import { trip } from '../fixtures/ndls.js';
import { ApiError, conflict, fields, invalid, serviceRef } from './catalog.js';
import { assess, settings, suppressPending, type Journey, type Outcome } from './journey.js';

const outcomes: readonly Outcome[] = ['original-boarded','backup-boarded','other','unknown'];
export const commands = new Map<string, string[]>([
  ['allowance',['extraMinutes','preferenceVersion']], ['monitor',['service','version']], ['board',[]], ['inbound',[]], ['end',[]],
  ['outcome',['value','durationBand']], ['exposure',['version']], ['unenroll',[]]
]);

export function passengerChange(row: Journey, command: string, input: unknown): boolean {
  const data = fields(input,['tripId','run',...commands.get(command)!]);
  if (data.tripId !== row.id) throw new ApiError(403,'trip_scope','Use the journey belonging to this session');
  if (!Number.isInteger(data.run)) invalid('Supply the run from the current card');
  if (row.run !== data.run) conflict('Journey has been reset. Refresh the card');
  const current = settings(row);
  const asOf = row.decision.assessedAt;
  if (command === 'exposure') {
    const version = data.version;
    if (typeof version !== 'number' || !row.trace.some(t => t.version === version && t.assessment))
      invalid('Unknown decision version for this run');
    row.exposures ??= [];
    if (row.exposures.some(e => e.version === version)) return false;
    row.exposures.push({version, renderedAt:new Date().toISOString()});
    return true;
  }
  if (command === 'outcome') {
    if (row.phase !== 'closed') conflict('Close the trip before reporting an outcome');
    const value = data.value as Outcome;
    if (!outcomes.includes(value)) invalid('Choose original-boarded, backup-boarded, other or unknown');
    const band = data.durationBand;
    if (band !== undefined && (typeof band !== 'string' || !['under-12','12-18','over-18'].includes(band)))
      invalid('Invalid transfer-duration band');
    if (row.outcome?.value === value && row.outcome.durationBand === band) return false;
    if (row.outcome) conflict('An outcome was already recorded');
    row.outcome = {value, ...(typeof band === 'string' && {durationBand:band}), source:'passenger', recordedAt:new Date().toISOString()};
    return true;
  }
  if (row.phase === 'closed') {
    if ((command === 'end' && current.ended) || (command === 'board' && current.boarding === 'boarded')) return false;
    conflict('Journey is complete');
  }
  if (command === 'end' || command === 'board') {
    row.settings = command === 'end' ? {...current, ended:true} : {...current, boarding:'boarded'};
    row.phase = 'closed';
    row.clockActive = false;
    row.enrolled = false;
    suppressPending(row);
    assess(row,asOf,command,'passenger',false);
    return true;
  }
  if (command === 'inbound') {
    if (current.boarding === 'still-inbound') return false;
    if (row.decision.action !== 'Did you board?') conflict('Refresh the boarding assessment');
    row.settings = {...current,boarding:'still-inbound'};
    assess(row,asOf,command,'passenger',false);
    return true;
  }
  if (command === 'unenroll') {
    if (!row.enrolled) return false;
    row.enrolled = false;
    suppressPending(row);
    return true;
  }
  if (command === 'allowance') {
    const minutes = data.extraMinutes;
    if (typeof minutes !== 'number' || !Number.isSafeInteger(minutes) || minutes < 0 || !Number.isSafeInteger(minutes+24))
      invalid('extraMinutes must be a nonnegative whole number of minutes');
    if (!Number.isInteger(data.preferenceVersion)) invalid('Supply the preferenceVersion from the card');
    if (minutes === current.extraMinutes) return false;
    if (data.preferenceVersion !== (row.preferenceVersion ?? 1)) conflict('Walking allowance changed. Refresh the card');
    row.preferenceVersion = (row.preferenceVersion ?? 1) + 1;
    row.settings = {...current,extraMinutes:minutes};
  } else {
    const desired = serviceRef(data.service);
    if (!Number.isInteger(data.version)) invalid('Supply the displayed decision version');
    if (sameService(desired,current.onward)) return false;
    if (data.version !== row.decision.version) conflict('Decision changed. Refresh the backup before switching');
    const original = row.original ?? trip.onward;
    const selected = sameService(desired,original) ? original : row.decision.backup?.call;
    if (!selected || !sameService(selected,desired)) conflict('Choose the booked service or the currently offered backup');
    row.settings = {...current,onward:selected,bookedOnward:original};
  }
  assess(row,asOf,command,'passenger',false,command === 'monitor');
  // Leave space in the single DynamoDB item for the remaining bounded feed, closure and feedback.
  if (Buffer.byteLength(JSON.stringify(row)) > 200_000)
    throw new ApiError(409,'demo_capacity','Demo run history is full. Ending the journey remains available');
  return true;
}
