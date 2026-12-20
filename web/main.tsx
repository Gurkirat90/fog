import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Card } from '../app/journey.js';
import { EntryForm, Lifecycle, defaultSel, type RouteSel } from './Lifecycle.js';
import { Badge } from './components/ui/badge.js';
import { Button } from './components/ui/button.js';
import { Card as UiCard, CardContent } from './components/ui/card.js';
import { Separator } from './components/ui/separator.js';
import { Disclosure } from './Assessment.js';
import { Maximize, Minus, Plus } from 'lucide-react';
import { Assessment, day, time, Why } from './Assessment.js';
import { Explore } from './Explore.js';
import { PREDICTION_LIFETIME_MINUTES } from '../domain/model.js';
import { request, RequestError, saveCard, savedCard, forgetCard, type Act, type Saved } from './client.js';
import './style.css';

function focus(id:string) { requestAnimationFrame(()=>document.getElementById(id)?.focus()); }
function RouteVisual({card,sel}:{card:Card|null;sel:RouteSel}) {
  const legs = card?.decision.legs;
  const hubCode = legs?.inbound.call.station ?? (sel.connect || 'NDLS');
  const effIn = legs?.inbound.call.train ?? sel.inTrain;
  const effOut = legs?.onward.call.train ?? sel.outTrain;
  const live = /^\d{5}$/.test(effIn) && /^\d{5}$/.test(effOut);
  const [pts,setPts] = useState<{x:number;y:number;code:string;name:string}[][]>([]);
  const [view,setView] = useState({k:1,tx:0,ty:0});
  const [picked,setPicked] = useState<{x:number;y:number;text:string}|null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{x:number;y:number;tx:number;ty:number}|null>(null);
  const [dragging,setDragging] = useState(false);
  useEffect(()=>{
    if (!live) { setPts([]); return; }
    let off = false;
    const stops = async (train: string) => {
      try {
        const r = await fetch('https://lokox.devh.in/api/v1/train/schedule', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({train})});
        const d = await r.json();
        return (d.stations ?? []).filter((s:any)=>s.is_stop && s.lat && s.lng).map((s:any)=>({code:s.code, name:s.name ?? s.code, lat:s.lat, lng:s.lng}));
      } catch { return []; }
    };
    void Promise.all([stops(effIn), stops(effOut)]).then(([a,b])=>{
      if (off) return;
      const near = (list:any[], dir:number, code:string) => {
        const i = list.findIndex((s:any)=>s.code===hubCode);
        if (i < 0) return [];
        const j = code ? list.findIndex((s:any)=>s.code===code) : -1;
        if (dir < 0) return list.slice(j > -1 && j < i ? j : Math.max(0,i-3), i+1);
        return list.slice(i, j > i ? j+1 : i+4);
      };
      let routes = [near(a,-1,sel.from), near(b,1,sel.to)].filter(r=>r.length > 1);
      const hub = routes.flat().find(x=>x.code===hubCode);
      if (hub) routes = routes.map((r,idx)=>{
        const explicit = idx === 0 ? sel.from : sel.to;
        if (explicit && r.some(x=>x.code===explicit)) return r;
        const kept = r.filter(x=>x===hub || (Math.abs(x.lat-hub.lat) < 1.1 && Math.abs(x.lng-hub.lng) < 1.4));
        return kept.length > 1 ? kept : r.slice(0,2);
      }).filter(r=>r.length > 1);
      if (!routes.length) return;
      const all = routes.flat();
      const minLng = Math.min(...all.map(s=>s.lng)), maxLng = Math.max(...all.map(s=>s.lng));
      const minLat = Math.min(...all.map(s=>s.lat)), maxLat = Math.max(...all.map(s=>s.lat));
      const px = (s:any) => 36 + (s.lng - minLng) / Math.max(maxLng - minLng, .01) * 348;
      const py = (s:any) => 248 - (s.lat - minLat) / Math.max(maxLat - minLat, .01) * 200;
      setPts(routes.map(r=>r.map(s=>({x:px(s), y:py(s), code:s.code, name:s.name}))));
    });
    return ()=>{ off = true; };
  },[live, effIn, effOut, sel.from, sel.to, hubCode]);
  useEffect(()=>{
    const svg = svgRef.current; if (!svg) return;
    const onWheel = (e:WheelEvent) => {
      e.preventDefault();
      setView(v=>{
        const k2 = Math.min(4, Math.max(.6, v.k * (e.deltaY < 0 ? 1.15 : 1/1.15)));
        return {k:k2, tx:210 - (210 - v.tx) * (k2 / v.k), ty:145 - (145 - v.ty) * (k2 / v.k)};
      });
    };
    svg.addEventListener('wheel', onWheel, {passive:false});
    return ()=>svg.removeEventListener('wheel', onWheel);
  },[]);
  const zoom = (f:number) => setView(v=>{
    const k2 = Math.min(4, Math.max(.6, v.k * f));
    return {k:k2, tx:210 - (210 - v.tx) * (k2 / v.k), ty:145 - (145 - v.ty) * (k2 / v.k)};
  });
  const label = (leg: NonNullable<typeof legs>['inbound'], prefix: string) =>
    'Train ' + leg.call.train + ' ' + prefix + ' ' + time(leg.instant);
  const track = (points:{x:number;y:number}[], color:string, key:string) => points.length > 1 && <g key={key} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={'M'+points.map(p=>String(Math.round(p.x))+' '+String(Math.round(p.y))).join(' L')} stroke={color} strokeWidth="7"/>
    <path d={'M'+points.map(p=>String(Math.round(p.x))+' '+String(Math.round(p.y))).join(' L')} stroke="#f7f2e7" strokeWidth="7" strokeDasharray="1.5 9" opacity=".55"/>
  </g>;
  const hub = pts.flat().find(p=>p.code===hubCode);
  const dot = (p:{x:number;y:number}, text:string, key:string) => <g key={key} onClick={()=>setPicked({x:p.x,y:p.y,text})} style={{cursor:'pointer'}}>
    <circle cx={p.x} cy={p.y} r="13" fill="transparent"/>
    <circle cx={p.x} cy={p.y} r="5" fill="#fffefa" stroke="var(--ink)" strokeWidth="2.5"/>
  </g>;
  const bubble = picked && <g pointerEvents="none">
    <rect x={Math.min(412 - (picked.text.length * 7.5 + 20), Math.max(4, picked.x - (picked.text.length * 7.5 + 20) / 2))} y={Math.max(4, picked.y - 44)} width={picked.text.length * 7.5 + 20} height="27" rx="8" fill="var(--ink)"/>
    <text x={Math.min(412 - (picked.text.length * 7.5 + 20), Math.max(4, picked.x - (picked.text.length * 7.5 + 20) / 2)) + 10} y={Math.max(4, picked.y - 44) + 18} fontSize="12.5" fontWeight="650" fill="#fffefa">{picked.text}</text>
  </g>;
  return <div className="map-panel relative bg-secondary border border-border rounded-lg p-6 flex-col justify-center min-h-[340px] sticky top-5 max-[860px]:static max-[860px]:min-h-0 max-[860px]:py-4 max-[860px]:px-4 flex">
    <svg ref={svgRef} viewBox="0 0 420 290" role="img" aria-label={'Railway routes via ' + hubCode} style={{touchAction:'none', cursor:'grab'}}
      onPointerDown={e=>{ (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = {x:e.clientX, y:e.clientY, tx:view.tx, ty:view.ty}; setDragging(true); }}
      onPointerMove={e=>{ const d = drag.current, svg = svgRef.current; if (!d || !svg) return;
        const f = 420 / svg.getBoundingClientRect().width;
        setView(v=>({...v, tx:d.tx + (e.clientX - d.x) * f, ty:d.ty + (e.clientY - d.y) * f})); }}
      onPointerUp={()=>{ drag.current = null; setDragging(false); }} onPointerLeave={()=>{ drag.current = null; setDragging(false); }}>
      <g className={dragging ? 'map-viewport dragging' : 'map-viewport'} style={{transform:`translate(${view.tx}px,${view.ty}px) scale(${view.k})`, transformOrigin:'210px 145px', transformBox:'view-box'} as React.CSSProperties}>
      {pts.length ? <>
        {track(pts[0] ?? [], 'var(--red)', 'in')}{track(pts[1] ?? [], 'var(--ink)', 'out')}
        {pts.flat().filter(p=>p.code!==hubCode).map((p,i)=>dot(p, p.name + ' · ' + p.code, 's'+i))}
        {hub && <><circle cx={hub.x} cy={hub.y} r="21" fill="var(--red)" className="hub-pulse"/>
        <circle cx={hub.x} cy={hub.y} r="10" fill="var(--red)" stroke="#fffefa" strokeWidth="3.5"/>
        <text x={Math.min(320,Math.max(110,hub.x))} y={hub.y < 100 ? hub.y + 42 : hub.y - 28} textAnchor="middle" fontSize="16" fontWeight="750" fill="var(--ink)">{hub.name} · {hub.code}</text></>}
      </> : <>
        <line x1="20" y1="246" x2="196" y2="132" stroke="var(--red)" strokeWidth="7" strokeLinecap="round"/>
        <line x1="20" y1="246" x2="196" y2="132" stroke="#f7f2e7" strokeWidth="7" strokeDasharray="1.5 9" opacity=".55"/>
        <line x1="224" y1="118" x2="398" y2="30" stroke="var(--ink)" strokeWidth="7" strokeLinecap="round"/>
        <line x1="224" y1="118" x2="398" y2="30" stroke="#f7f2e7" strokeWidth="7" strokeDasharray="1.5 9" opacity=".55"/>
        <circle cx="215" cy="125" r="24" fill="var(--red)" className="hub-pulse"/>
        <circle cx="215" cy="125" r="13" fill="var(--red)" stroke="#fffefa" strokeWidth="4"/>
        <text x="24" y="230" fontSize="15" fontWeight="650" fill="var(--ink)">{legs ? label(legs.inbound,'arrives') : 'Train ' + (sel.inTrain || '—') + ' arrives'}</text>
        <text x="215" y="162" textAnchor="middle" fontSize="17" fontWeight="750" fill="var(--ink)">{hubCode}</text>
        <text x="215" y="180" textAnchor="middle" fontSize="12.5" fill="var(--muted)">connecting station</text>
        <text x="400" y="18" textAnchor="end" fontSize="15" fontWeight="650" fill="var(--ink)">{legs ? label(legs.onward,'departs') : 'Train ' + (sel.outTrain || '—') + ' departs'}</text>
        {dot({x:80,y:205}, legs ? label(legs.inbound,'arrives') : 'Inbound arrival', 'fa')}
        {dot({x:215,y:125}, 'Connecting station · ' + hubCode, 'fh')}
        {dot({x:335,y:62}, legs ? label(legs.onward,'departs') : 'Onward departure', 'fd')}
      </>}
      {bubble}
      </g>
    </svg>
    <div className="absolute top-3.5 right-3.5 flex flex-col gap-1.5">
      <Button type="button" size="icon" variant="secondary" aria-label="Zoom in" className="size-9 rounded-md bg-card shadow-sm" onClick={()=>zoom(1.25)}><Plus/></Button>
      <Button type="button" size="icon" variant="secondary" aria-label="Zoom out" className="size-9 rounded-md bg-card shadow-sm" onClick={()=>zoom(1/1.25)}><Minus/></Button>
      <Button type="button" size="icon" variant="secondary" aria-label="Reset view" className="size-9 rounded-md bg-card shadow-sm" onClick={()=>{setView({k:1,tx:0,ty:0});setPicked(null);}}><Maximize/></Button>
    </div>
    <p className="text-muted-foreground text-[.85rem] mt-3.5 text-center">{pts.length ? 'Live routes via ' + hubCode + ' — drag to pan, scroll to zoom, tap a station.' : 'Drag to pan, scroll to zoom, tap a station.'}</p>
  </div>;
}
function App() {
  const [card,setCard] = useState<Card|null>(null);
  const [preview,setPreview] = useState<Card|null>(null);
  const [busy,setBusy] = useState(true);
  const [loaded,setLoaded] = useState(false);
  const [error,setError] = useState('');
  const [offline,setOffline] = useState(false);
  const [saved,setSaved] = useState<Saved|null>(null);
  const [now,setNow] = useState(Date.now);
  const [sel,setSelState] = useState<RouteSel>(()=>{ try { return {...defaultSel, ...JSON.parse(localStorage.getItem('fog-route-sel') ?? '{}')}; } catch { return defaultSel; } });
  const onSel = (s:RouteSel) => { setSelState(s); try { localStorage.setItem('fog-route-sel', JSON.stringify(s)); } catch {} };
  const reported = useRef('');
  const changes = useRef(0);
  const writing = useRef(false);
  function receive(next:Card) {
    setCard(next);setSaved(saveCard(next));setOffline(false);
    setPreview(p=>p && p.id===next.id && p.run===next.run ? p : null);
  }
  function failed(e:unknown) {
    setPreview(null);
    if(e instanceof RequestError && ['session','scope'].includes(e.code)) {
      forgetCard();setSaved(null);setCard(null);setOffline(false);return;
    }
    const last=savedCard();
    setOffline(true);setSaved(last);setCard(last?.card ?? null);setNow(Date.now());
  }
  useEffect(()=>{
    let live=true;
    let timer:ReturnType<typeof setTimeout>;
    async function poll() {
      const revision=changes.current;
      const apply=()=>live && !writing.current && changes.current===revision;
      try {const next=await request<Card>('card');if(apply())receive(next);}
      catch(e){if(apply())failed(e);}
      finally {if(live){setLoaded(true);if(!writing.current)setBusy(false);timer=setTimeout(poll,1000);}}
    }
    void poll();
    return ()=>{live=false;clearTimeout(timer);};
  },[]);
  const act:Act = async(name,body)=>{
    if(writing.current || offline)return new RequestError('unavailable','Wait for the current journey');
    writing.current=true;changes.current++;setBusy(true);setError('');
    try {
      receive(await request<Card>(name,'POST',body));
      if(['sample','trips','end','board','inbound','monitor'].includes(name)) focus('action-heading');
      return null;
    } catch(e) {
      const issue=e instanceof RequestError ? e : new RequestError('network','Connection lost. Check current status before retrying.');
      if(['network','scope','session'].includes(issue.code))failed(issue);
      setError(issue.message);return issue;
    } finally {writing.current=false;setBusy(false);}
  };
  const d=card?.decision;
  const tripId=card?.id, run=card?.run, version=d?.version;
  useEffect(()=>{
    const key=[tripId,run,version].join('/');
    if(!offline && !preview && tripId && run && version && reported.current!==key){
      reported.current=key;
      void request('exposure','POST',{tripId,run,version}).catch(()=>{
        if(reported.current===key)reported.current='';
      });
    }
  },[offline,!!preview,tripId,run,version]);
  const elapsed=offline && saved? Math.max(0,(now-saved.savedAt)/60000):0;
  const stale=card && Object.values(card.decision.legs).some(l=>l.status==='predicted' && l.ageMinutes!==null && l.ageMinutes+elapsed>=PREDICTION_LIFETIME_MINUTES);
  const ok=['Keep the original plan','Keep monitoring the selected backup','Journey complete'];
  const tone=!d ? '' : ok.includes(d.action) ? 'verdict-ok' : ['Verify the named train','Correct the journey'].includes(d.action) ? 'verdict-bad' : 'verdict-warn';
  return <main className="w-[min(100%-40px,1040px)] mx-auto mt-6.5 mb-14 max-[520px]:w-[calc(100%-20px)]"><header className="flex items-center justify-between gap-3 mx-1 mb-4 text-muted-foreground text-[.875rem]"><span className="brand inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-foreground"><i className="brand-dot" aria-hidden="true"/>Fog Mode</span><span>Rail connection monitor</span></header>
    <div className="sr-only" role="status">{loaded && d && !preview ? (offline?'Saved assessment. ':'')+d.action : ''}</div>
    {!loaded ? <UiCard><CardContent className="p-8 py-11"><h1 className="text-3xl font-semibold">Loading journey…</h1></CardContent></UiCard> :
    preview && card && !offline ? <Explore base={preview} current={card} busy={busy} act={act}
      close={()=>{setPreview(null);focus('explore');}}/> : <div className="grid md:grid-cols-[minmax(300px,44%)_1fr] grid-cols-1 gap-5.5 items-start"><RouteVisual card={card} sel={sel}/>
    {!d || !card ? <UiCard className="shadow-[0_10px_15px_-3px_rgb(0_0_0/.1)]"><CardContent className="p-8 py-11"><p className="text-xs font-bold tracking-[.14em] uppercase text-destructive">Connecting station · {sel.connect || 'NDLS'}</p>
      <h1 className="text-4xl md:text-[2.7rem] font-bold tracking-tight leading-[1.14] my-3.5">Will you make<br/>your connection?</h1>
      <p className="text-muted-foreground max-w-[44ch] mb-6">{offline?'Connection unavailable. There is no saved assessment for this session.':'Fog Mode watches both trains and tells you whether to keep your ticket, line up a later train, or double-check the information.'}</p>
      <Button type="button" disabled={busy || offline} onClick={()=>act('sample')}>Try a sample journey</Button>
      <EntryForm act={act} busy={busy || offline} sel={sel} onSel={onSel}/>
    </CardContent></UiCard> : <UiCard asChild className={"shadow-[0_10px_15px_-3px_rgb(0_0_0/.1)] " + tone}><article><CardContent className="p-8 max-[520px]:p-5">
      {offline && saved && <div className="offline bg-[#fdf6e0] border border-[#ecd28f] rounded-md p-3.5 px-4 mb-4 text-[#6b4e08]"><strong>{stale?'Stale saved assessment':'Saved assessment'} · offline or refresh unavailable</strong>
        <p>Saved {new Date(saved.savedAt).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})} IST · {Math.floor(elapsed)} min ago. Reconnect to verify current status.</p></div>}
      <div className="flex justify-between items-center gap-3 text-muted-foreground text-[.82rem] mb-5"><Badge className="uppercase tracking-wider">{d.label}</Badge><span>{day(d.assessedAt)} · IST</span></div>
      
      <Assessment d={d} previous={card.previous} elapsed={elapsed} live={!offline && card.phase!=='closed'} card={card} act={act} busy={busy}/>
      <Why card={card}/>
      {!offline && card.phase!=='closed' && <Button type="button" variant="secondary" id="explore" className="w-full justify-between mt-4" onClick={()=>setPreview(card)}>Explore time and walking allowance <span aria-hidden="true">→</span></Button>}
      <section className="flex flex-wrap items-center justify-between gap-3 mt-5.5 mb-1 text-[.9rem] text-muted-foreground"><span>{card.enrolled ? card.channel+' alerts enabled':'Alerts off'}</span>
        {!offline && card.phase!=='closed' && <div className="flex flex-wrap gap-2.5 justify-start">
          {!card.enrolled && <Button type="button" variant="secondary" disabled={busy} onClick={()=>act('enroll')}>Enable {card.channel.toLowerCase()} alerts</Button>}
          {(card.phase==='ready' || card.canResume) && <Button type="button" disabled={busy} onClick={()=>act('start')}>{card.canResume?'Resume monitoring':card.live?'Start monitoring':'Start replay'}</Button>}</div>}
        {card.phase!=='ready' && <strong>{card.phase==='closed'?'Journey closed':card.phase==='running'?(card.live?'Live monitoring':'Replay running'):'Replay complete'}</strong>}
      </section>
      <Separator className="mt-5"/><footer className="flex flex-wrap justify-between gap-1.5 text-[#737373] text-[.8rem] pt-3.5"><span>{card.live?'Loko live status':'Synthetic timetable'} · {time(d.assessedAt)} IST</span><span>Decision {d.version} of this journey</span></footer>
      {!offline && <Lifecycle key={card.id+'/'+card.run} card={card} act={act} busy={busy} sel={sel} onSel={onSel}/>}
      <Disclosure title="Journey reference"><code className="break-all">{card.id}</code></Disclosure>
    </CardContent></article></UiCard>}</div>}
    {error && <p className="bg-[#fdf6e0] border border-[#ecd28f] rounded-md p-3.5 px-4 mt-4 text-[#6b4e08]" role="alert">{error}</p>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
if ('serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(()=>{});
