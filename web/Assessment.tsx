import React from 'react';
import type { Decision } from '../domain/decision.js';
import type { Card as CardT } from '../app/journey.js';
import { PREDICTION_LIFETIME_MINUTES } from '../domain/model.js';
import type { Act } from './client.js';
import { Badge } from './components/ui/badge.js';
import { Button } from './components/ui/button.js';
import { Card, CardContent } from './components/ui/card.js';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './components/ui/collapsible.js';
import { Separator } from './components/ui/separator.js';
import { cn } from './lib/utils.js';

export const time = (s:string | null) => s && Number.isFinite(Date.parse(s)) ?
  new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'}).format(new Date(s)) : 'Unknown';
export const day = (s:string) => new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',dateStyle:'long'}).format(new Date(s));
const enquiry = 'https://enquiry.indianrail.gov.in/ntes/';
const availability = 'https://www.indianrail.gov.in/enquiry/SEAT/SeatAvailability.html?locale=en';
const booking = 'https://www.irctc.co.in/';
type Leg = Decision['legs']['inbound'];

function legLabel(leg:Leg) {
  const change = leg.change?.report.change;
  if (change === 'cancelled') return 'Cancelled';
  if (change === 'departed' || (leg.call.leg === 'departure' && leg.status === 'confirmed' && !leg.issue)) return 'Departed';
  return time(leg.instant);
}
function TransferTrack({decision:d}:{decision:Decision}) {
  if (!d.allowance || d.gapMinutes === null) return null;
  const {min,max} = d.allowance;
  const left = Math.min(0,d.gapMinutes);
  const right = Math.max(max,d.gapMinutes);
  const position = (value:number) => (value-left)/(right-left)*100+'%';
  return <div className="mt-5 mb-2 mx-0.5" role="img"
    aria-label={`Transfer timeline. Arrival at ${time(d.legs.inbound.instant)}, departure at ${time(d.legs.onward.instant)}. Allow ${min} to ${max} minutes after arrival.`}>
    <div className="track"><i className="range" style={{left:position(min),width:(max-min)/(right-left)*100+'%'}}/>
      <i className="arrival-point" style={{left:position(0)}}/><i className="departure-point" style={{left:position(d.gapMinutes)}}/></div>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-[.78rem]"><span>● Arrives</span><span>◆ Departs</span><span>Shaded: the {min}–{max} min you need to change platforms</span></div>
  </div>;
}
export function Disclosure({title,children}:{title:string;children:React.ReactNode}) {
  return <Collapsible>
    <CollapsibleTrigger asChild><Button type="button" variant="ghost" className="h-11 px-0 font-semibold text-foreground hover:bg-transparent hover:text-foreground"><span aria-hidden="true" className="text-destructive font-bold">›</span><span>{title}</span></Button></CollapsibleTrigger>
    <CollapsibleContent forceMount className="data-[state=closed]:hidden">{children}</CollapsibleContent>
  </Collapsible>;
}
export function Assessment({d,previous,elapsed=0,live=false,card,act,busy=false}:{
  d:Decision;previous?:CardT['previous'];elapsed?:number;live?:boolean;card?:CardT;act?:Act;busy?:boolean
}) {
  const recovered = d.action === 'Keep the original plan' && previous &&
    ['Prepare the backup now','Keep the booking and check a backup','Check a later service'].includes(previous.action);
  const b = d.backup;
  const symbol:Record<Decision['action'],string>={
    'Journey complete':'✓','Keep the original plan':'✓','Keep monitoring the selected backup':'✓',
    'Did you board?':'?','Verify the named train':'?','Correct the journey':'!',
    'Check a later service':'↗','Keep the booking and check a backup':'↗',
    'Check a later backup':'↗','Prepare the backup now':'↗'
  };
  return <>
    <div key={d.action+'-'+d.version} className="verdict-in">
    <p className="text-xs font-bold tracking-[.14em] uppercase text-destructive">Connecting station <Badge variant="outline" className="ml-1 border-destructive text-destructive">{d.legs.inbound.call.station}</Badge></p>
    {recovered && <p className="inline-block mt-3 font-semibold text-sm text-[#14663c] bg-[#dff2e6] rounded-full px-3 py-1">Connection restored</p>}
    <h1 tabIndex={-1} id="action-heading" className="text-3xl md:text-4xl font-semibold tracking-tight leading-[1.16] mt-3 mb-2.5"><span className="state-icon" aria-hidden="true">{symbol[d.action]}</span>{d.action}</h1>
    {d.gapMinutes !== null && <p className="summary text-lg"><strong className="tabular-nums">{d.gapMinutes} min</strong> to change · Allow {d.allowance?.min}–{d.allowance?.max} min</p>}
    <p className="mt-1.5 text-muted-foreground max-w-[44ch]">{d.reason}.</p>
    </div>
    <section aria-label="Two-train timeline" className="mt-6 mb-1">
      <div className="legs grid grid-cols-2 gap-3.5">{(['inbound','onward'] as const).map((key,i)=>{
        const leg = d.legs[key];
        const age = leg.ageMinutes === null ? null : Math.floor(leg.ageMinutes + elapsed);
        return <section className="leg bg-secondary rounded-lg p-5" key={key}>
          <strong className={cn('time block text-[2.1rem] font-bold leading-[1.05] tracking-tight tabular-nums mb-1.5', legLabel(leg).length>6 && 'word text-[1.35rem]')}>{legLabel(leg)}</strong>
          <h2 className="text-[.95rem] font-bold">{i ? 'Onward departure' : 'Inbound arrival'}</h2>
          <p className="text-muted-foreground text-[.92rem]">Train {leg.call.train} · Platform {leg.platform ?? 'unknown'}</p>
          <small className="text-[#737373] text-[.8rem]">{age === null ? 'Timetable only' : 'Report age '+age+' min'}</small>
          <span className="leg-status text-[.8rem] font-semibold capitalize text-muted-foreground"> · {leg.status}</span>
          {leg.change && <span className="block text-[.82rem] font-semibold">Confirmed {leg.change.report.change} · {Math.floor((leg.changeAgeMinutes ?? 0)+elapsed)} min ago</span>}
          {leg.status === 'predicted' && age !== null && age >= PREDICTION_LIFETIME_MINUTES && <b className="block text-destructive text-[.82rem] font-semibold">Expired estimate</b>}
          {leg.issue && leg.issue !== 'report expired' && leg.issue !== 'timetable only' && <b className="block text-destructive text-[.82rem] font-semibold">{leg.issue}</b>}
        </section>;
      })}</div>
      <TransferTrack decision={d}/>
    </section>
    {b && <Card className="backup rounded-lg my-5 shadow-none" aria-label="Backup service"><CardContent className="p-5">
      <p className="text-xs font-bold tracking-[.14em] uppercase text-destructive">{b.basis === 'verified' ? 'Verified later train' : 'Later train · check before booking'}</p>
      <h2 className="text-xl font-bold tracking-tight mt-1.5 mb-1.5">Check the {time(b.departure)} service{day(b.departure) !== day(d.assessedAt) && " on "+day(b.departure)}</h2><p className="text-muted-foreground">Seat availability {b.seats}. You keep your original reservation.</p>
      <Disclosure title="Train details and booking links">
        <dl className="grid sm:grid-cols-[auto_1fr] grid-cols-1 gap-y-1.5 gap-x-4 my-3 text-[.93rem] [&_dt]:font-semibold [&_dd]:m-0"><dt>Backup train</dt><dd>Train {b.call.train}</dd><dt>Route</dt><dd>{b.call.station} → {b.call.destination}</dd><dt>Origin service date</dt><dd>{b.call.serviceDate}</dd>
          <dt>Departure at {b.call.station}</dt><dd>{day(b.departure)} · {time(b.departure)} IST</dd>
          <dt>Reachable from</dt><dd>{day(b.earliestBoarding)} · {time(b.earliestBoarding)} IST</dd><dt>Departure evidence</dt>
          <dd>{b.evidence.source} · {b.evidence.ageMinutes === null ? 'timetable only, verify first' : Math.floor(b.evidence.ageMinutes+elapsed)+' min old'}</dd></dl>
        <p>For a real journey, enter the train number, stations, date, class and quota to check seats.</p>
        <Separator className="my-2"/>
        <a className="flex items-center justify-between py-2.5 font-semibold no-underline hover:text-destructive hover:underline" href={enquiry} rel="noreferrer">Verify departure on NTES <span aria-hidden="true">↗</span></a>
        <Separator/>
        <a className="flex items-center justify-between py-2.5 font-semibold no-underline hover:text-destructive hover:underline" href={availability} rel="noreferrer">Check seat availability <span aria-hidden="true">↗</span></a>
        <Separator/>
        <a className="flex items-center justify-between py-2.5 font-semibold no-underline hover:text-destructive hover:underline" href={booking} rel="noreferrer">Open IRCTC booking <span aria-hidden="true">↗</span></a>
        <Separator/>
        <a className="flex items-center justify-between py-2.5 font-semibold no-underline hover:text-destructive hover:underline" href="https://contents.irctc.co.in/en/bookEticket.html" rel="noreferrer">IRCTC booking guide <span aria-hidden="true">↗</span></a>
        {live && card && act && <Button type="button" variant="secondary" className="mt-3" disabled={busy} onClick={()=>act('monitor',{
          tripId:card.id,run:card.run,version:d.version,service:{train:b.call.train,serviceDate:b.call.serviceDate}})}>Monitor backup {b.call.train}</Button>}
      </Disclosure>
    </CardContent></Card>}
    {!b && d.enquiry && <Card className="handoff rounded-lg my-5 shadow-none"><CardContent className="p-5">
      <h2 className="text-xl font-bold tracking-tight mt-1 mb-1.5">{d.action === 'Verify the named train' ? 'Verify the latest report' : 'Check later departures'}</h2>
      {d.noBackupReason && d.noBackupReason !== 'No shortlist needed for this action' && <p className="text-muted-foreground">{d.noBackupReason}.</p>}
      <Separator className="my-2"/>
      <a className="flex items-center justify-between py-2.5 font-semibold no-underline hover:text-destructive hover:underline" href={enquiry} rel="noreferrer">Open official train enquiry <span aria-hidden="true">↗</span></a></CardContent></Card>}
    {d.action === 'Did you board?' && live && card && act && <div className="flex flex-wrap gap-2.5 justify-start mt-4">
      <Button type="button" disabled={busy} onClick={()=>act('board',{tripId:card.id,run:card.run})}>Yes, I boarded</Button>
      <Button type="button" variant="secondary" disabled={busy} onClick={()=>act('inbound',{tripId:card.id,run:card.run})}>I’m still inbound</Button></div>}
  </>;
}
export function Why({card}:{card:CardT}) {
  const d=card.decision;
  return <Disclosure title="Why this changed">
    <div className="pb-3">
    <p>{card.previous ? 'Previously: '+card.previous.action+' at '+time(card.previous.changedAt)+' IST.' : 'This is the first assessment.'}</p>
    <dl className="grid sm:grid-cols-[auto_1fr] grid-cols-1 gap-y-1.5 gap-x-4 my-3 text-[.93rem] [&_dt]:font-semibold [&_dd]:m-0">{Object.values(d.legs).map(leg=><React.Fragment key={leg.call.leg}><dt>Train {leg.call.train}</dt>
      <dd>{leg.source} · {leg.sourceAt ? time(leg.sourceAt)+' IST' : 'no live report'}
      {leg.change && ' · confirmed '+leg.change.report.change+' at '+time(leg.change.sourceAt)+' IST'}</dd></React.Fragment>)}
      {d.allowance && <><dt>Walking estimate</dt><dd>{d.allowance.assumption} · {d.allowance.min}–{d.allowance.max} min including {d.allowance.extraMinutes} extra.</dd></>}
    </dl></div></Disclosure>;
}
