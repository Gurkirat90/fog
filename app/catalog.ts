import { at, backup, inbound, onward } from '../fixtures/ndls.js';
import { sameService, type Service, type StationCall } from '../domain/model.js';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
export function invalid(message: string): never {
  throw new ApiError(400, 'invalid_input', message);
}
export function conflict(message: string): never {
  throw new ApiError(409, 'conflict', message);
}
export function fields(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Expected a JSON object');
  for (const k of Object.keys(value)) if (!allowed.includes(k)) invalid('Unexpected field: ' + k);
  return value as Record<string, unknown>;
}
export function serviceRef(value: unknown): Service {
  const {train, serviceDate} = fields(value, ['train','serviceDate']);
  if (typeof train !== 'string' || !train.trim() || typeof serviceDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)) invalid('Provide train and serviceDate (YYYY-MM-DD)');
  return {train:train.trim().toUpperCase(), serviceDate};
}

// The entire dated synthetic catalogue. DLI deliberately exercises the different-terminal case.
export const departures: StationCall[] = [
  onward, backup, {...backup, train:'D', scheduled:at('19:45')},
  {...onward, train:'E', station:'DLI'}
];
export function itinerary(input: unknown) {
  const data = fields(input,['inbound','onward','destination','connect']);
  const a = serviceRef(data.inbound);
  const b = serviceRef(data.onward);
  if (typeof data.destination !== 'string' || !data.destination.trim()) invalid('Provide the destination');
  const connection = departures.find(c => sameService(c,b));
  if (!sameService(inbound,a) || !connection)
    throw new ApiError(422,'unsupported_service','No matching dated services in the synthetic timetable');
  if (data.connect !== undefined && (typeof data.connect !== 'string' || data.connect.trim().toUpperCase() !== inbound.station))
    throw new ApiError(422,'unsupported_service','Connecting station is not in the synthetic timetable');
  if (connection.station !== inbound.station)
    throw new ApiError(422,'station_mismatch', 'Inbound arrives at ' + inbound.station + ' but onward departs ' + connection.station);
  if (connection.destination !== data.destination.trim().toUpperCase())
    throw new ApiError(422,'destination_mismatch','Onward service does not reach the requested destination');
  return connection;
}
