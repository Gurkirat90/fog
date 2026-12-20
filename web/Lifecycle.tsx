import React, { useEffect, useRef, useState } from 'react';
import type { Card as CardT } from '../app/journey.js';
import type { Act } from './client.js';
import { Button } from './components/ui/button.js';
import { Card, CardContent } from './components/ui/card.js';
import { Input } from './components/ui/input.js';
import { Label } from './components/ui/label.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select.js';
import { Disclosure } from './Assessment.js';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ComboOpt {value:string;label:string}
export function ComboboxField({id,label,name,value,onChange,load,placeholder}:{
  id:string;label:string;name:string;value:string;onChange:(v:string)=>void;
  load:(q:string)=>Promise<ComboOpt[]>;placeholder:string;
}) {
  const [open,setOpen] = useState(false);
  const [query,setQuery] = useState('');
  const [options,setOptions] = useState<ComboOpt[]>([]);
  useEffect(()=>{ if (open) setQuery(value); },[open, value]);
  useEffect(()=>{
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) { setOptions([]); return; }
    const t = setTimeout(async ()=>{ try { setOptions(await load(q)); } catch { setOptions([]); } },250);
    return ()=>clearTimeout(t);
  },[open, query, load]);
  const pick = (v:string) => { onChange(v); setOpen(false); };
  return <div className="grid gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    <input type="hidden" name={name} value={value}/>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" id={id} variant="outline" role="combobox" aria-expanded={open} aria-label={label}
          className="rounded-full h-11 px-4.5 w-full justify-between font-medium">
          <span className="truncate">{value || placeholder}</span><ChevronsUpDown className="opacity-50"/>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder={placeholder} value={query} onValueChange={setQuery}/>
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup>
              {query.trim().length >= 1 && <CommandItem value={'use:'+query} onSelect={()=>pick(query.trim().toUpperCase())}>Use “{query.trim().toUpperCase()}”</CommandItem>}
              {options.map(o=><CommandItem key={o.value} value={o.value} onSelect={()=>pick(o.value)}>
                <Check className={cn('mr-2', value===o.value ? 'opacity-100' : 'opacity-0')}/>{o.value}
                <span className="text-muted-foreground ml-2 truncate">{o.label}</span>
              </CommandItem>)}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  </div>;
}
export async function searchStations(q:string): Promise<ComboOpt[]> {
  const r = await fetch('https://lokox.devh.in/api/v1/search/station?q=' + encodeURIComponent(q.slice(-3)));
  const d = await r.json();
  return Array.isArray(d) ? d.filter((o:any)=>o?.code).slice(0,8).map((o:any)=>({value:o.code,label:o.name ?? ''})) : [];
}
export async function searchTrains(q:string): Promise<ComboOpt[]> {
  const r = await fetch('https://lokox.devh.in/api/v1/search/train?q=' + encodeURIComponent(q));
  const d = await r.json();
  return Array.isArray(d) ? d.flatMap((o:any)=>Object.entries(o).map(([value,label])=>({value,label:String(label)}))).slice(0,8) : [];
}

export interface RouteSel {from:string;to:string;connect:string;inTrain:string;outTrain:string}
export const defaultSel: RouteSel = {from:'',to:'DEMO-EAST',connect:'NDLS',inTrain:'A',outTrain:'B'};
export function EntryForm({act,busy,sel,onSel}: {act:Act;busy:boolean;sel:RouteSel;onSel:(s:RouteSel)=>void}) {
  const [mismatch,setMismatch] = useState(false);
  return <Disclosure title="Enter dated services">
    <form className="grid sm:grid-cols-2 grid-cols-1 gap-3.5 my-4 mb-1.5 max-w-[34rem]" onSubmit={async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const service = (leg:string) => ({train:data.get(leg),serviceDate:data.get(leg+'Date')});
      const issue = await act('trips',{inbound:service('inbound'),onward:service('onward'),destination:data.get('destination'),connect:data.get('connect')});
      setMismatch(issue?.code === 'station_mismatch');
      if (issue?.code === 'station_mismatch') document.getElementById('onward-train')?.focus();
    }}>
      <p className="sm:col-span-2 text-muted-foreground text-[.92rem]">Synthetic demo: Train A connects to B at NDLS for DEMO-EAST, 18 December 2026. For real trains, pick any connecting station and enter 5-digit train numbers — live status comes from Loko, and the map follows your selection.</p>
      <ComboboxField id="from-station" label="From station" name="from" value={sel.from} placeholder="Search stations…" load={searchStations} onChange={v=>onSel({...sel,from:v})}/>
      <ComboboxField id="to-station" label="To station" name="destination" value={sel.to} placeholder="Search stations…" load={searchStations} onChange={v=>onSel({...sel,to:v})}/>
      <ComboboxField id="connect-station" label="Connecting station" name="connect" value={sel.connect} placeholder="Search stations…" load={searchStations} onChange={v=>onSel({...sel,connect:v})}/>
      <ComboboxField id="inbound-train" label="Inbound train" name="inbound" value={sel.inTrain} placeholder="Search trains…" load={searchTrains} onChange={v=>onSel({...sel,inTrain:v})}/>
      <div className="grid gap-1.5"><Label htmlFor="inbound-date">Inbound service date</Label>
        <Input id="inbound-date" required type="date" name="inboundDate" defaultValue="2026-12-18" className="rounded-full h-11 px-4.5"/></div>
      <span aria-invalid={mismatch} className="contents"><ComboboxField id="onward-train" label="Onward train" name="onward" value={sel.outTrain} placeholder="Search trains…" load={searchTrains} onChange={v=>onSel({...sel,outTrain:v})}/></span>
      {mismatch && <div id="station-fix" className="sm:col-span-2 bg-[#fde3e7] rounded-md p-3.5 text-[#8c1023]"><p className="mb-2.5">Train E leaves from Delhi Junction (DLI). Choose an onward service at New Delhi (NDLS).</p>
        <Button type="button" variant="secondary" onClick={()=>{onSel({...sel,outTrain:'B'});document.getElementById('onward-train')?.focus();setMismatch(false);}}>Use Train B at NDLS</Button></div>}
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
