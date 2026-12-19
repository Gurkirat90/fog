import React, { useEffect, useRef, useState } from 'react';
import type { Card as CardT } from '../app/journey.js';
import type { Act } from './client.js';
import { Button } from './components/ui/button.js';
import { Card, CardContent } from './components/ui/card.js';
import { Input } from './components/ui/input.js';
import { Label } from './components/ui/label.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select.js';
import { Disclosure } from './Assessment.js';

export interface RouteSel {from:string;to:string;connect:string;inTrain:string;outTrain:string}
export const defaultSel: RouteSel = {from:'',to:'DEMO-EAST',connect:'NDLS',inTrain:'A',outTrain:'B'};
export function EntryForm({act,busy,sel,onSel}: {act:Act;busy:boolean;sel:RouteSel;onSel:(s:RouteSel)=>void}) {
  const [mismatch,setMismatch] = useState(false);
  const [options,setOptions] = useState<{code:string;name:string}[]>([]);
  const onward = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const q = sel.connect && sel.connect!=='NDLS' ? sel.connect : (sel.from || sel.to);
    if (q.length < 2 || /DEMO/.test(q)) return;
    const t = setTimeout(async ()=>{
      try {
        const r = await fetch('https://lokox.devh.in/api/v1/search/station?q=' + encodeURIComponent(q.slice(-3)));
        const d = await r.json();
        if (Array.isArray(d)) setOptions(d.filter((o:any)=>o?.code).slice(0,8));
      } catch { /* suggestions are a convenience; free text still works */ }
    },300);
    return ()=>clearTimeout(t);
  },[sel.from, sel.to, sel.connect]);
  const stationInput = (label:string, key:'from'|'to'|'connect') => <div className="grid gap-1.5">
    <Label htmlFor={key+'-station'}>{label}</Label>
    <Input id={key+'-station'} name={key==='connect'?'connect':key==='to'?'destination':key} list="station-options" autoComplete="off" className="rounded-full h-11 px-4.5"
    value={sel[key]} onChange={e=>onSel({...sel,[key]:e.target.value.toUpperCase()})}/></div>;
  return <Disclosure title="Enter dated services">
    <form className="grid sm:grid-cols-2 grid-cols-1 gap-3.5 my-4 mb-1.5 max-w-[34rem]" onSubmit={async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const service = (leg:string) => ({train:data.get(leg),serviceDate:data.get(leg+'Date')});
      const issue = await act('trips',{inbound:service('inbound'),onward:service('onward'),destination:data.get('destination'),connect:data.get('connect')});
      setMismatch(issue?.code === 'station_mismatch');
      if (issue?.code === 'station_mismatch') onward.current?.focus();
    }}>
      <p className="sm:col-span-2 text-muted-foreground text-[.92rem]">Synthetic demo: Train A connects to B at NDLS for DEMO-EAST, 18 December 2026. For real trains, pick any connecting station and enter 5-digit train numbers — live status comes from Loko, and the map follows your selection.</p>
      {stationInput('From station','from')}
      {stationInput('To station','to')}
      {stationInput('Connecting station','connect')}
      <datalist id="station-options">{options.map(o=><option key={o.code} value={o.code} label={o.name}/>)}</datalist>
      <div className="grid gap-1.5"><Label htmlFor="inbound-train">Inbound train</Label>
        <Input id="inbound-train" required name="inbound" className="rounded-full h-11 px-4.5" value={sel.inTrain} onChange={e=>onSel({...sel,inTrain:e.target.value})}/></div>
      <div className="grid gap-1.5"><Label htmlFor="inbound-date">Inbound service date</Label>
        <Input id="inbound-date" required type="date" name="inboundDate" defaultValue="2026-12-18" className="rounded-full h-11 px-4.5"/></div>
      <div className="grid gap-1.5"><Label htmlFor="onward-train">Onward train</Label>
        <Input id="onward-train" required name="onward" ref={onward} aria-invalid={mismatch} aria-describedby={mismatch?'station-fix':undefined} className="rounded-full h-11 px-4.5" value={sel.outTrain} onChange={e=>onSel({...sel,outTrain:e.target.value})}/></div>
      {mismatch && <div id="station-fix" className="sm:col-span-2 bg-[#fde3e7] rounded-md p-3.5 text-[#8c1023]"><p className="mb-2.5">Train E leaves from Delhi Junction (DLI). Choose an onward service at New Delhi (NDLS).</p>
        <Button type="button" variant="secondary" onClick={()=>{onSel({...sel,outTrain:'B'});onward.current?.focus();setMismatch(false);}}>Use Train B at NDLS</Button></div>}
      <div className="grid gap-1.5"><Label htmlFor="onward-date">Onward service date</Label>
        <Input id="onward-date" required type="date" name="onwardDate" defaultValue="2026-12-18" className="rounded-full h-11 px-4.5"/></div>
      <Button type="submit" disabled={busy} className="justify-self-start sm:col-span-2">Assess connection</Button>
    </form>
  </Disclosure>;
}
export function Lifecycle({card,act,busy,sel,onSel}: {card:CardT;act:Act;busy:boolean;sel:RouteSel;onSel:(s:RouteSel)=>void}) {
  const [band,setBand] = useState('');
  const scope = {tripId:card.id, run:card.run};
  const send = (name:string, body = {}) => act(name,{...scope,...body});
  const monitor = (service:CardT['original']) => send('monitor',{version:card.decision.version,
    service:{train:service.train,serviceDate:service.serviceDate}});
  if (card.phase === 'closed') {
    return <section className="mt-4.5">
      {card.outcome ? <p className="my-4.5">Reported outcome · {card.outcome.value}</p> : <Card className="my-4.5 shadow-none bg-secondary"><CardContent className="p-4">
        <fieldset>
        <legend className="font-bold">Which train did you take? (optional)</legend>
        <div className="grid gap-3 mt-3">
          <div className="grid gap-1.5"><Label htmlFor="duration-band">Transfer duration (optional)</Label>
            <Select value={band} onValueChange={setBand}>
              <SelectTrigger id="duration-band" className="rounded-full h-11 px-4.5 w-full"><SelectValue placeholder="Skip duration"/></SelectTrigger>
              <SelectContent>
                <SelectItem value="skip">Skip duration</SelectItem><SelectItem value="under-12">Under 12 minutes</SelectItem><SelectItem value="12-18">12–18 minutes</SelectItem><SelectItem value="over-18">Over 18 minutes</SelectItem>
              </SelectContent>
            </Select></div>
        </div>
        </fieldset>
        <div className="flex flex-wrap gap-2.5 mt-3.5">{[['original-boarded','Original boarded'],
          ['backup-boarded','Backup boarded'],
          ['other','Other'],['unknown','Unknown']].map(([value,label])=><Button type="button" variant="secondary" key={value} onClick={()=>send('outcome',{value,...(band && band!=='skip' && {durationBand:band})})}>{label}</Button>)}</div>
      </CardContent></Card>}
      <Button type="button" onClick={()=>act('sample')}>New sample journey</Button>
      <EntryForm act={act} busy={busy} sel={sel} onSel={onSel}/>
    </section>;
  }
  return <Disclosure title="Manage journey">
    <div className="flex flex-wrap gap-2.5 my-4">
      {card.original.train !== card.monitored.train && <Button type="button" variant="secondary" onClick={()=>monitor(card.original)}>Monitor original</Button>}
      {card.enrolled && <Button type="button" variant="secondary" onClick={()=>send('unenroll')}>Turn off alerts</Button>}
      <Button type="button" onClick={()=>send('board')}>I boarded</Button>
      <Button type="button" variant="secondary" onClick={()=>send('end')}>End monitoring</Button>
    </div>
  </Disclosure>;
}
