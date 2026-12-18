import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../app/http.js';
import { advance, applyBatch, baseline, BeforeAcceptance, deliver, modify, reset, scheduled, WORK_PAGE,
  type Card, type Store } from '../app/journey.js';
import { LocalStore } from '../local/store.js';
import { at, backup, change, date, events, inbound, prediction } from '../fixtures/ndls.js';

const ref = (train:string) => ({train,serviceDate:date});
const manual = {inbound:ref('A'),onward:ref('B'),destination:'DEMO-EAST'};
function http(store:Store, path:string, cookie='', body?:unknown, method='POST') {
  return route({method,path:'/api/'+path,cookie,body:JSON.stringify(body),client:'fog-card'},store,'.',false);
}
async function session(store:Store) {
  const response = await http(store,'trips','',manual);
  assert.equal(response.statusCode,201);
  const first: Card = JSON.parse(response.body);
  const cookie = (response.headers as Record<string,string>)['Set-Cookie']!.split(';')[0]!;
  const scope = {tripId:first.id,run:first.run};
  const post = (name:string,data:object={}) => http(store,name,cookie,{...scope,...data});
  const card = async (): Promise<Card> => JSON.parse((await http(store,'card',cookie,undefined,'GET')).body);
  const start = async () => {
    for (const name of ['enroll','start']) assert.equal((await http(store,name,cookie)).statusCode,200);
    return (await store.get(first.id))!.lastTick;
  };
  return {id:first.id,cookie,post,card,start,scope};
}
function signal() {
  let resolve!: () => void;
  const wait = new Promise<void>(r=>{resolve=r;});
  return {wait,resolve};
}

test('manual API derives NDLS, rejects mismatched terminals, dates, destinations and injected fields',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  for (const [body,code] of [
    [{...manual,onward:ref('E')},'station_mismatch'],
    [{...manual,onward:{train:'B',serviceDate:'2026-12-19'}},'unsupported_service'],
    [{...manual,destination:'Elsewhere'},'destination_mismatch'],
    [{...manual,station:'NDLS'},'invalid_input'],
  ] as const) {
    const response = await http(db,'trips','',body);
    assert.equal(JSON.parse(response.body).code,code);
    assert.equal(response.statusCode,code==='invalid_input'?400:422);
  }
  const passenger = await session(db);
  assert.equal((await passenger.card()).monitored.station,'NDLS');
  assert.equal((await passenger.post('allowance',{extraMinutes:-1})).statusCode,400);
  assert.equal((await passenger.post('outcome',{value:'unknown'})).statusCode,409);
  for (const name of ['reset','tick','clock','trace','ingest']) assert.equal((await passenger.post(name)).statusCode,404);
});

test('switch follows the offered dated service, supersedes pending warning and permits returning to original',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const p = await session(db);
  const slot = await p.start();
  await advance(db,p.id,slot+1,'risk');
  assert.equal((await p.post('monitor',{service:ref('D'),version:2})).statusCode,409);
  assert.equal((await p.post('monitor',{service:ref('C'),version:1})).statusCode,409);
  let card:Card = JSON.parse((await p.post('monitor',{service:ref('C'),version:2})).body);
  assert.equal(card.decision.legs.onward.call.train,'C');
  assert.equal(card.decision.action,'Verify the named train');
  assert.equal(card.decision.version,3);
  assert.equal(card.outcome,null);
  await deliver(db,p.id,async()=>assert.fail('obsolete B warning'));
  assert.equal((await db.get(p.id))!.outbox[0]?.state,'superseded');
  await advance(db,p.id,slot+2,'repeat');
  await advance(db,p.id,slot+3,'B2');
  assert.equal((await p.card()).decision.legs.onward.call.train,'C');
  card = JSON.parse((await p.post('monitor',{service:ref('B'),version:3})).body);
  assert.equal(card.decision.action,'Keep the original plan');
  assert.equal(card.decision.gapMinutes,28);
  card = JSON.parse((await p.post('allowance',{extraMinutes:15,preferenceVersion:1})).body);
  assert.equal(card.decision.action,'Keep the booking and check a backup');
  assert.equal(card.preferenceVersion,2);
  assert.equal((await p.post('allowance',{extraMinutes:10,preferenceVersion:1})).statusCode,409);
  assert.equal((await p.post('allowance',{extraMinutes:15,preferenceVersion:1})).statusCode,200);
  assert.deepEqual([card.decision.allowance!.min,card.decision.allowance!.max],[27,33]);
});

test('two sessions: close A with pending warning, replay and dispatch, B continues through recovery',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const a = await session(db), b = await session(db);
  const slot = Math.max(await a.start(),await b.start())+1;
  await scheduled(db,slot,'source',async()=>{});
  for (const op of ['end','allowance','exposure','outcome']) {
    assert.equal((await a.post(op,{tripId:b.id})).statusCode,403);
  }
  assert.equal((await http(db,'card',a.cookie.replace(a.id,b.id),undefined,'GET')).statusCode,401);
  const beforeClose = (await db.get(a.id))!;
  assert.equal(beforeClose.outbox[0]?.state,'pending');
  const closed:Card = JSON.parse((await a.post('end')).body);
  assert.equal(closed.phase,'closed');
  assert.equal(closed.decision.action,'Journey complete');
  assert.equal(closed.outcome,null);
  assert.equal(await db.put(beforeClose,beforeClose.rev),false);
  const frozen = (await db.get(a.id))!;
  await advance(db,a.id,slot+1,'after-closure');
  await deliver(db,a.id,async()=>assert.fail('email after close'));
  assert.deepEqual(await db.get(a.id),frozen);
  for (const op of ['allowance','monitor','board']) assert.equal((await a.post(op)).statusCode,409);
  for (const op of ['start','enroll']) assert.equal((await http(db,op,a.cookie)).statusCode,409);
  assert.equal((await a.post('end')).statusCode,200);
  const sent:string[] = [];
  const dispatch = (id:string)=>deliver(db,id,async msg=>{sent.push(msg.key); return 'local-test';});
  await scheduled(db,slot+1,'duplicate',dispatch);
  await scheduled(db,slot+2,'recovery',dispatch);
  assert.deepEqual(sent,[b.id+'/1/2',b.id+'/1/3']);
  assert.equal((await b.card()).decision.action,'Keep the original plan');
  assert.deepEqual((await db.get(b.id))!.exposures,[]);
  assert.equal((await a.post('outcome',{value:'unknown'})).statusCode,200);
  assert.equal((await a.post('outcome',{value:'unknown'})).statusCode,200);
  assert.equal((await a.post('outcome',{value:'other'})).statusCode,409);
});

test('board confirmation is terminal, outcomes and rendered exposures require distinct owner operations',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  for (const value of ['original-boarded','backup-boarded','other','unknown']) {
    const p = await session(db);
    await p.card();
    assert.deepEqual((await db.get(p.id))!.exposures,[]);
    assert.equal((await p.post('exposure',{version:99})).statusCode,400);
    for (let n=0;n<2;n++) assert.equal((await p.post('exposure',{version:1})).statusCode,200);
    assert.equal((await db.get(p.id))!.exposures?.length,1);
    assert.equal((await p.post('board')).statusCode,200);
    assert.equal((await p.card()).outcome,null);
    const result = await p.post('outcome',{value,durationBand:'12-18'});
    assert.equal(result.statusCode,200);
    assert.equal(JSON.parse(result.body).outcome.value,value);
    assert.equal(JSON.parse(result.body).outcome.source,'passenger');
    await reset(db,p.id);
    assert.equal((await p.post('end')).statusCode,409); // old run
  }
});

test('late input remains in history; a silent feed expires exactly at ten simulated minutes',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const p = await session(db); const slot = await p.start();
  for (let i=1;i<=4;i++) await scheduled(db,slot+i,'tick-'+i,async()=>{});
  const recovered = (await db.get(p.id))!;
  assert.ok(recovered.history.some(e=>e.id==='B-late'));
  assert.equal(recovered.decision.legs.onward.eventId,'B2');
  assert.equal(recovered.decision.version,3);
  for (let i=5;i<=10;i++) await scheduled(db,slot+i,'quiet',async()=>{});
  const stillFresh = await p.card();
  assert.equal(stillFresh.decision.version,3);
  assert.equal(stillFresh.decision.legs.inbound.ageMinutes,9);
  await scheduled(db,slot+11,'expiry',async()=>{});
  const expired = (await db.get(p.id))!;
  assert.equal(expired.lastEvent,'freshness');
  assert.equal(expired.decision.legs.inbound.ageMinutes,10);
  assert.equal(expired.decision.action,'Verify the named train');
  assert.equal(expired.decision.version,4);
  assert.deepEqual(expired.history,recovered.history);
});

test('concurrent observation copies coalesce; changed backup creates one replacement alert',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const p = await session(db); await p.start();
  const ingest = (record:typeof events.A2, asOf:string)=>modify(db,p.id,row=>{
    applyBatch(row,[record],asOf,'feed');
    return true;
  });
  await Promise.all([ingest(events.A2,at('18:11')),ingest(events.A2,at('18:11'))]);
  assert.equal((await db.get(p.id))!.outbox.length,1);
  const cancelled = change(backup,'cancelled','18:12');
  await Promise.all([ingest(cancelled,at('18:12')),ingest(cancelled,at('18:12'))]);
  const row = (await db.get(p.id))!;
  assert.equal(row.decision.backup?.call.train,'D');
  assert.deepEqual(row.outbox.map(a=>[a.version,a.state]),[[2,'superseded'],[3,'pending']]);
  assert.equal(row.trace.filter(t=>t.assessment).length,3);
  await deliver(db,p.id,async a=>{assert.match(a.message,/19:45/);return 'local-test';});
});

test('known rejection retries the same key; ambiguous acceptance can duplicate provider delivery',async t=>{
  const now = Date.now();
  t.mock.timers.enable({apis:['Date'],now});
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const p = await session(db); await advance(db,p.id,(await p.start())+1,'warning');
  const receipts:string[] = [];
  await assert.rejects(deliver(db,p.id,async()=>{throw new BeforeAcceptance('provider rejected');}));
  let a = (await db.get(p.id))!.outbox[0]!;
  assert.deepEqual([a.state,a.lastFailure,a.attempts],['pending','before-acceptance',1]);
  t.mock.timers.tick(5000);
  await assert.rejects(deliver(db,p.id,async a=>{receipts.push(a.key);throw new Error('ack lost');}));
  await deliver(db,p.id,async()=>assert.fail('ambiguous claim still leased'));
  t.mock.timers.tick(60_001);
  await deliver(db,p.id,async a=>{receipts.push(a.key);return 'second-receipt';});
  a = (await db.get(p.id))!.outbox[0]!;
  assert.deepEqual(receipts,[a.key,a.key]);
  assert.deepEqual([a.attempts,a.recoveredLeases,a.lastFailure,a.publication],[3,1,'acceptance-unknown','second-receipt']);
});

test('an expired worker finishing after its replacement cannot overwrite its receipt',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.now()});
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const p = await session(db); await advance(db,p.id,(await p.start())+1,'risk');
  const started = signal(), resume = signal();
  const old = deliver(db,p.id,async()=>{started.resolve(); await resume.wait; return 'old-receipt';});
  await started.wait;
  t.mock.timers.tick(60_001);
  await deliver(db,p.id,async()=> 'replacement-receipt');
  resume.resolve(); await old;
  assert.equal((await db.get(p.id))!.outbox[0]?.publication,'replacement-receipt');
});

test('worker rechecks consent after preflight; accepted in-flight send cannot reopen completed trip',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  for (const inFlight of [false,true]) {
    const p = await session(db); await advance(db,p.id,(await p.start())+1,'risk');
    const entered = signal(), resume = signal();
    const worker = deliver(db,p.id,async(_a,stillCurrent)=>{
      entered.resolve(); await resume.wait;
      if (!inFlight) {assert.equal(await stillCurrent(),false); return;}
      return 'already-accepted';
    });
    await entered.wait;
    assert.equal((await p.post(inFlight?'end':'unenroll')).statusCode,200);
    resume.resolve(); await worker;
    const row = (await db.get(p.id))!;
    assert.equal(row.outbox[0]?.state,'superseded');
    assert.equal(row.outbox[0]?.publication,inFlight?'already-accepted':undefined);
    assert.equal(row.phase,inFlight?'closed':'running');
  }
});

test('bounded scheduler page advances beyond its first sixteen active journeys',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const now = Date.now();
  for (let i=0;i<WORK_PAGE+1;i++) {
    const row = baseline(String(i),'unused',now); row.phase='running'; await db.put(row,0);
  }
  const count = () => Number(db.db.prepare("SELECT COUNT(*) AS n FROM trips WHERE json_extract(body,'$.step')=1").get()!.n);
  await scheduled(db,now+1,'first-page',async()=>{});
  assert.equal(count(),WORK_PAGE);
  await scheduled(db,now+2,'tail',async()=>{});
  assert.equal(count(),WORK_PAGE+1);
});

test('a retimed named backup revises the card and pending alert; evidence-only updates stay quiet',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const p = await session(db); await advance(db,p.id,(await p.start())+1,'risk');
  for (const [id,dep,source,version] of [
    ['C-live','19:25','18:11',3], ['C-delay','19:30','18:12',4], ['C-refresh','19:30','18:13',4]
  ] as const) {
    await modify(db,p.id,row=>{
      applyBatch(row,[prediction(id,backup,dep,source)],at(source),'feed'); return true;
    });
    const card = await p.card();
    assert.equal(card.decision.version,version);
    assert.equal(card.decision.backup!.departure,at(dep));
  }
  const row = (await db.get(p.id))!;
  assert.deepEqual(row.outbox.map(a=>a.state),['superseded','superseded','pending']);
  assert.equal(row.outbox[2]?.event,'C-delay');
  const result = await p.post('monitor',{service:ref('C'),version:4});
  assert.equal(JSON.parse(result.body).decision.action,'Keep monitoring the selected backup');
});

test('Stage 3 completed replay stays frozen until explicit resume and then expires',async t=>{
  const db = new LocalStore(':memory:'); t.after(()=>db.db.close());
  const p = await session(db), slot = await p.start();
  for (let i=1;i<=3;i++) await advance(db,p.id,slot+i,'fixture');
  await modify(db,p.id,r=>{
    delete r.clockActive; delete r.original; delete r.settings; delete r.exposures; delete r.outcome; delete r.lastEvent;
    return true;
  });
  assert.equal((await p.card()).canResume,true);
  assert.equal((await http(db,'start',p.cookie)).statusCode,200);
  const start = (await db.get(p.id))!.lastTick;
  for (let i=1;i<=10;i++) await advance(db,p.id,start+i,'resumed');
  assert.equal((await p.card()).decision.action,'Verify the named train');
});

test('scoped history preview uses ingest time and never writes preferences, exposures or deliveries',async t=>{
  const db=new LocalStore(':memory:');t.after(()=>db.db.close());
  const p=await session(db), other=await session(db);
  const slot=await p.start();
  for(let step=1;step<=4;step++)await advance(db,p.id,slot+step,'replay');
  const before=await db.get(p.id);
  const inspect=(time:string,extraMinutes=0)=>p.post('preview',{asOf:at(time),extraMinutes});
  assert.equal(JSON.parse((await inspect('18:12')).body).legs.onward.eventId,'B1');
  assert.equal(JSON.parse((await inspect('18:13',15)).body).action,'Keep the booking and check a backup');
  assert.equal((await inspect('18:15')).statusCode,400);
  assert.equal((await inspect('18:13',-1)).statusCode,400);
  assert.equal((await p.post('preview',{tripId:other.id,asOf:at('18:12'),extraMinutes:0})).statusCode,403);
  assert.deepEqual(await db.get(p.id),before);
  const applied=JSON.parse((await p.post('allowance',{preferenceVersion:1,extraMinutes:15})).body);
  assert.equal(applied.preferenceVersion,2);assert.equal(applied.extraMinutes,15);
  assert.equal(applied.decision.gapMinutes,28);
});

test('historical preview follows the monitoring target that was known at the selected instant',async t=>{
  const db=new LocalStore(':memory:');t.after(()=>db.db.close());
  const p=await session(db), slot=await p.start();
  await advance(db,p.id,slot+1,'risk');
  await p.post('monitor',{service:ref('C'),version:2});
  await advance(db,p.id,slot+2,'repeat');
  for(const [instant,train] of [['18:10','B'],['18:11','C']]) {
    const result=JSON.parse((await p.post('preview',{asOf:at(instant!),extraMinutes:0})).body);
    assert.equal(result.legs.onward.call.train,train);
  }
});

test('after a switch, an already booked service cannot reappear as a new backup',async t=>{
  const db=new LocalStore(':memory:');t.after(()=>db.db.close());
  const p=await session(db);
  const slot=await p.start();
  await advance(db,p.id,slot+1,'first-warning');
  const switched=await p.post('monitor',{version:2,service:ref('C')});
  assert.equal(switched.statusCode,200);
  await modify(db,p.id,row=>{
    applyBatch(row,[prediction('A-slip',inbound,'19:17','18:14'),
      prediction('C-now',backup,'19:25','18:14'),prediction('B-held',row.original!,'19:40','18:14')],
      at('18:14'),'paired-delay');
    return true;
  });
  const card=await p.card();
  assert.equal(card.original.train,'B');
  assert.equal(card.monitored.train,'C');
  assert.equal(card.decision.action,'Prepare the backup now');
  assert.equal(card.decision.backup?.call.train,'D');
  assert.equal(card.decision.backup?.seats,'unknown');
  const returned:Card=JSON.parse((await p.post('monitor',{version:card.decision.version,service:ref('B')})).body);
  assert.equal(returned.decision.action,'Keep the original plan');
  assert.equal(returned.decision.gapMinutes,23);
});
