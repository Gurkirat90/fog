import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { route } from '../app/http.js';
import { deliver, scheduled } from '../app/journey.js';
import { pollLive } from '../app/loko.js';
import { LocalStore } from './store.js';

const store = new LocalStore();
const port = Number(process.env.PORT ?? 4173);
const cadence = Number(process.env.FOG_TICK_MS ?? 8000);
if (!Number.isFinite(cadence) || cadence < 500) throw new Error('Invalid tick interval');
let busy = false;
setInterval(async () => {
  if (busy || store.db.prepare('SELECT paused FROM scheduler LIMIT 1').get()?.paused) return;
  busy = true;
  try {
    await scheduled(store, Date.now(), 'local-' + randomUUID(), id => deliver(store, id, async alert => {
      const publication = 'local-' + randomUUID();
      store.db.prepare('INSERT INTO inbox VALUES(?,?)').run(publication, JSON.stringify(alert));
      return publication;
    }));
  } catch { console.error('Local scheduler failed; eligible work will retry'); }
  finally { busy = false; }
}, cadence);
const lokoCadence = Number(process.env.FOG_LOKO_POLL_MS ?? 60000);
if (!Number.isFinite(lokoCadence) || lokoCadence < 10000) throw new Error('Invalid Loko poll interval');
const publish = async (id: string) => deliver(store, id, async alert => {
  const publication = 'local-' + randomUUID();
  store.db.prepare('INSERT INTO inbox VALUES(?,?)').run(publication, JSON.stringify(alert));
  return publication;
});
let lokoBusy = false;
setInterval(async () => {
  if (lokoBusy || store.db.prepare('SELECT paused FROM scheduler LIMIT 1').get()?.paused) return;
  lokoBusy = true;
  try { await pollLive(store, publish); }
  catch { console.error('Loko poll failed; eligible work will retry'); }
  finally { lokoBusy = false; }
}, lokoCadence);
const server=createServer(async (req,res) => {
  try {
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 4096) { res.writeHead(413).end('Request exceeds 4 KiB'); return; }
      chunks.push(chunk);
    }
    const result = await route({method:req.method ?? '', path:(req.url ?? '/').split('?')[0]!,
      body:Buffer.concat(chunks).toString('utf8'), cookie:req.headers.cookie ?? '', client:String(req.headers['x-fog-client'] ?? '')}, store, resolve('build/web'), false);
    const headers: Record<string,string | string[]> = {...result.headers};
    if ('multiValueHeaders' in result) Object.assign(headers,result.multiValueHeaders);
    res.writeHead(result.statusCode,headers).end(result.body);
  } catch { res.writeHead(500).end('Unable to load the journey'); }
});
server.listen(port,'127.0.0.1',() => {
  const address=server.address();
  if(address && typeof address!=='string') console.log('Fog Mode · http://127.0.0.1:' + address.port + '/');
});
