import React from 'react';
import type { Decision } from '../domain/decision.js';
import type { Card } from '../app/journey.js';
import { PREDICTION_LIFETIME_MINUTES } from '../domain/model.js';
import type { Act } from './client.js';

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
  return <div className="transfer-strip" role="img"
    aria-label={`Transfer timeline. Arrival at ${time(d.legs.inbound.instant)}, departure at ${time(d.legs.onward.instant)}. Allow ${min} to ${max} minutes after arrival.`}>
    <div className="track"><i className="range" style={{left:position(min),width:(max-min)/(right-left)*100+'%'}}/>
      <i className="arrival-point" style={{left:position(0)}}/><i className="departure-point" style={{left:position(d.gapMinutes)}}/></div>
    <div className="legend"><span>● Arrival</span><span>◆ Departure</span><span>▨ Transfer range</span></div>
  </div>;
}
export function Assessment({d,previous,elapsed=0,live=false,card,act,busy=false}:{
  d:Decision;previous?:Card['previous'];elapsed?:number;live?:boolean;card?:Card;act?:Act;busy?:boolean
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
    <p className="eyebrow station">New Delhi <span>NDLS</span></p>
    {recovered && <p className="restored">Connection restored</p>}
    <h1 tabIndex={-1} id="action-heading"><span className="state-icon" aria-hidden="true">{symbol[d.action]}</span>{d.action}</h1>
    {d.gapMinutes !== null && <p className="summary"><strong>{d.gapMinutes} min</strong> to change · Allow {d.allowance?.min}–{d.allowance?.max} min</p>}
    <p className="reason">{d.reason}.</p>
    <section className="timeline" aria-label="Two-train timeline">
      <div className="legs">{(['inbound','onward'] as const).map((key,i)=>{
        const leg = d.legs[key];
        const age = leg.ageMinutes === null ? null : Math.floor(leg.ageMinutes + elapsed);
        return <section key={key}><h2 className="eyebrow">{i ? 'Onward departure' : 'Inbound arrival'}</h2>
          <strong className={'time'+(legLabel(leg).length>6?' word':'')}>{legLabel(leg)}</strong>
          <p>Train {leg.call.train} · Platform {leg.platform ?? 'unknown'}</p>
          <small>{age === null ? 'Timetable only' : 'Report age '+age+' min'}</small>
          <span className="leg-status">{leg.status}</span>
          {leg.change && <span className="change-report">Confirmed {leg.change.report.change} · {Math.floor((leg.changeAgeMinutes ?? 0)+elapsed)} min ago</span>}
          {leg.status === 'predicted' && age !== null && age >= PREDICTION_LIFETIME_MINUTES && <b className="expired">Expired estimate</b>}
          {leg.issue && leg.issue !== 'report expired' && leg.issue !== 'timetable only' && <b className="expired">{leg.issue}</b>}
        </section>;
      })}</div>
      <TransferTrack decision={d}/>
    </section>
    {b && <aside className="backup" aria-label="Backup service">
      <p className="eyebrow">{b.basis === 'verified' ? 'Verified departure' : 'Scheduled backup · verify before booking'}</p>
      <h2>Check the {time(b.departure)} service{day(b.departure) !== day(d.assessedAt) && " on "+day(b.departure)}</h2><p>Seat availability {b.seats}. You keep your original reservation.</p>
      <details><summary>Backup details</summary>
        <dl><dt>Backup train</dt><dd>Train {b.call.train}</dd><dt>Route</dt><dd>{b.call.station} → {b.call.destination}</dd><dt>Origin service date</dt><dd>{b.call.serviceDate}</dd>
          <dt>Departure at {b.call.station}</dt><dd>{day(b.departure)} · {time(b.departure)} IST</dd>
          <dt>Reachable from</dt><dd>{day(b.earliestBoarding)} · {time(b.earliestBoarding)} IST</dd><dt>Departure evidence</dt>
          <dd>{b.evidence.source} · {b.evidence.ageMinutes === null ? 'timetable only, verify first' : Math.floor(b.evidence.ageMinutes+elapsed)+' min old'}</dd></dl>
        <p>For a real journey, enter the train number, stations, date, class and quota to check seats.</p>
        <a href={enquiry} rel="noreferrer">Verify departure on NTES ↗</a>
        <a href={availability} rel="noreferrer">Check seat availability ↗</a>
        <a href={booking} rel="noreferrer">Open IRCTC booking ↗</a>
        <a href="https://contents.irctc.co.in/en/bookEticket.html" rel="noreferrer">IRCTC booking guide ↗</a>
        {live && card && act && <button className="secondary" disabled={busy} onClick={()=>act('monitor',{
          tripId:card.id,run:card.run,version:d.version,service:{train:b.call.train,serviceDate:b.call.serviceDate}})}>Monitor backup {b.call.train}</button>}
      </details>
    </aside>}
    {!b && d.enquiry && <aside className="handoff"><h2>{d.action === 'Verify the named train' ? 'Verify the latest report' : 'Check later departures'}</h2>
      {d.noBackupReason && d.noBackupReason !== 'No shortlist needed for this action' && <p>{d.noBackupReason}.</p>}
      <a href={enquiry} rel="noreferrer">Open official train enquiry ↗</a></aside>}
    {d.action === 'Did you board?' && live && card && act && <div className="buttons">
      <button disabled={busy} onClick={()=>act('board',{tripId:card.id,run:card.run})}>Yes, I boarded</button>
      <button disabled={busy} className="secondary" onClick={()=>act('inbound',{tripId:card.id,run:card.run})}>I’m still inbound</button></div>}
  </>;
}
export function Why({card}:{card:Card}) {
  const d=card.decision;
  return <details className="why"><summary>Why this changed</summary>
    <p>{card.previous ? 'Previously: '+card.previous.action+' at '+time(card.previous.changedAt)+' IST.' : 'This is the first assessment.'}</p>
    <dl>{Object.values(d.legs).map(leg=><React.Fragment key={leg.call.leg}><dt>Train {leg.call.train}</dt>
      <dd>{leg.source} · {leg.sourceAt ? time(leg.sourceAt)+' IST' : 'no live report'}
      {leg.change && ' · confirmed '+leg.change.report.change+' at '+time(leg.change.sourceAt)+' IST'}</dd></React.Fragment>)}
      {d.allowance && <><dt>Walking estimate</dt><dd>{d.allowance.assumption} · {d.allowance.min}–{d.allowance.max} min including {d.allowance.extraMinutes} extra.</dd></>}
    </dl></details>;
}
