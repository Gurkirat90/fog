import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { trip } from '../fixtures/ndls.js';
import { sameService } from '../domain/model.js';
import { ApiError, conflict, fields, invalid, itinerary, serviceRef } from './catalog.js';
import { resolveLiveTrip } from './loko.js';
import { preview } from './preview.js';
import { commands, passengerChange } from './lifecycle.js';
import { baseline, modify, view, type Store } from './journey.js';

export interface Request {method: string; path: string; cookie: string; client: string; body?: string}
const json = (statusCode: number, body: unknown, headers: Record<string,string> = {}) => ({
  statusCode, headers: {'Content-Type':'application/json', 'Cache-Control':'no-store', ...headers}, body: JSON.stringify(body)
});
const cacheScope = (id:string,run:number,expires:number,secure:boolean) =>
  'fog_view=' + id + '.' + run + '; Path=/; SameSite=Strict; Expires=' +
  new Date(expires*1000).toUTCString() + (secure ? '; Secure' : '');
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
export async function route(req: Request, store: Store, webDir: string, secure: boolean) {
  try {
    return await handle(req,store,webDir,secure);
  } catch (err) {
    if (err instanceof ApiError) return json(err.status,{code:err.code,error:err.message});
    throw err;
  }
}
async function handle(req: Request, store: Store, webDir: string, secure: boolean) {
  const channel = secure ? 'Private demo email' : 'Local test inbox';
  if (req.method === 'GET' && (req.path === '/' || req.path === '/sw.js' || /^\/assets\/[\w-]+\.(js|css)$/.test(req.path))) {
    const path = req.path === '/' ? 'index.html' : req.path.slice(1);
    const body = await readFile(join(webDir, path), 'utf8').catch(() => null);
    if (body === null) return json(404, {error:'Asset unavailable'});
    return {statusCode:200, headers:{'Content-Type':path.endsWith('.js') ? 'text/javascript' :
      path.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8', 'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}, body};
  }
  if (req.method === 'POST' && req.client !== 'fog-card') return json(403, {error:'Use the journey card'});
  const session = /(?:^|;\s*)fog=([\da-f-]{36})\.([\da-f]{64})(?:;|$)/.exec(req.cookie);
  const saved = session ? await store.get(session[1]!) : undefined;
  const row = saved && saved.expires > Date.now()/1000 && saved.ownerHash === digest(session![2]!) ? saved : undefined;
  let body: unknown = {};
  if (req.body) {
    if (Buffer.byteLength(req.body) > 4096) return json(413,{error:'Request exceeds 4 KiB'});
    try { body = JSON.parse(req.body); } catch { invalid('Invalid JSON body'); }
  }
  if (req.method === 'POST' && (req.path === '/api/sample' || req.path === '/api/trips')) {
    const manual = req.path === '/api/trips';
    let seed: Awaited<ReturnType<typeof resolveLiveTrip>> | undefined;
    let original = trip.onward;
    if (manual) {
      try { original = itinerary(body); }
      catch (err) {
        if (!(err instanceof ApiError) || err.code !== 'unsupported_service') throw err;
        const data = fields(body,['inbound','onward','destination','connect']);
        const a = serviceRef(data.inbound), b = serviceRef(data.onward);
        if (!/^\d{5}$/.test(a.train) || !/^\d{5}$/.test(b.train) || typeof data.destination !== 'string' || !data.destination.trim()) throw err;
        seed = await resolveLiveTrip({inboundTrain:a.train, inboundDate:a.serviceDate, onwardTrain:b.train, onwardDate:b.serviceDate, destination:data.destination, station:typeof data.connect==='string' && data.connect.trim() ? data.connect.trim().toUpperCase() : undefined});
        original = seed.configured.onward;
      }
    }
    if (!manual) fields(body,[]);
    if (row && row.phase !== 'closed') {
      if (manual && !sameService(row.original ?? trip.onward,original)) conflict('End the current journey first');
      return json(200, view(row, channel));
    }
    const secret = randomBytes(32).toString('hex');
    const fresh = baseline(randomUUID(), digest(secret), Date.now(), 1, original, seed);
    if (!await store.put(fresh, 0)) throw new Error('Sample creation conflict');
    const owner = 'fog=' + fresh.id + '.' + secret + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400' + (secure ? '; Secure' : '');
    return {...json(201,view(fresh,channel),{'Set-Cookie':owner}),multiValueHeaders:{
      'Set-Cookie':[owner,cacheScope(fresh.id,fresh.run,fresh.expires,secure)]}};
  }
  if (!row) return json(401, {error:'Open a journey in this session'});
  if (req.method === 'GET' && req.path === '/api/card') return json(200,view(row,channel),{'Set-Cookie':cacheScope(row.id,row.run,row.expires,secure)});
  if (req.method === 'POST' && req.path === '/api/preview') return json(200, preview(row,body));
  const command = req.path.slice('/api/'.length);
  if (req.method !== 'POST' || !req.path.startsWith('/api/') ||
      (!commands.has(command) && command !== 'enroll' && command !== 'start')) {
    return json(404, {error:'Unknown route'});
  }
  const updated = await modify(store, row.id, r => {
    if (r.ownerHash !== row.ownerHash || r.run !== row.run) conflict('Journey changed. Refresh the card');
    if (commands.has(command)) return passengerChange(r,command,body);
    fields(body,[]);
    if (r.phase === 'closed') conflict('Journey is complete');
    if (command === 'enroll') {
      if (r.enrolled) return false;
      r.enrolled = true;
    } else {
      if (r.phase === 'finished' && r.clockActive === undefined) r.clockActive = true;
      else if (r.phase === 'ready') r.phase = 'running';
      else return false;
      r.lastTick = Date.now();
    }
    return true;
  });
  return updated ? json(200, view(updated, channel)) : json(410, {error:'Journey expired'});
}
