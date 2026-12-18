import React, { useRef, useState } from 'react';
import type { Card } from '../app/journey.js';

import type { Act } from './client.js';
export function EntryForm({act,busy}: {act:Act;busy:boolean}) {
  const [mismatch,setMismatch] = useState(false);
  const onward = useRef<HTMLInputElement>(null);
  return <details><summary>Enter dated services</summary>
    <form onSubmit={async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const service = (leg:string) => ({train:data.get(leg),serviceDate:data.get(leg+'Date')});
      const issue = await act('trips',{inbound:service('inbound'),onward:service('onward'),destination:data.get('destination')});
      setMismatch(issue?.code === 'station_mismatch');
      if (issue?.code === 'station_mismatch') onward.current?.focus();
    }}>
      <p>Use the synthetic timetable for 18 December 2026. Train A connects to B or C at NDLS for DEMO-EAST.</p>
      <label>Inbound train <input required name="inbound" defaultValue="A"/></label>
      <label>Inbound service date <input required type="date" name="inboundDate" defaultValue="2026-12-18"/></label>
      <label>Onward train <input required name="onward" ref={onward} aria-invalid={mismatch} aria-describedby={mismatch?'station-fix':undefined} defaultValue="B"/></label>
      {mismatch && <div id="station-fix"><p>Train E leaves from Delhi Junction (DLI). Choose an onward service at New Delhi (NDLS).</p>
        <button className="secondary" type="button" onClick={()=>{if (onward.current) {onward.current.value='B';onward.current.focus();}setMismatch(false);}}>Use Train B at NDLS</button></div>}
      <label>Onward service date <input required type="date" name="onwardDate" defaultValue="2026-12-18"/></label>
      <label>Destination <input required name="destination" defaultValue="DEMO-EAST"/></label>
      <button disabled={busy}>Assess connection</button>
    </form>
  </details>;
}
export function Lifecycle({card,act,busy}: {card:Card;act:Act;busy:boolean}) {
  const [band,setBand] = useState('');
  const scope = {tripId:card.id, run:card.run};
  const send = (name:string, body = {}) => act(name,{...scope,...body});
  const monitor = (service:Card['original']) => send('monitor',{version:card.decision.version,
    service:{train:service.train,serviceDate:service.serviceDate}});
  if (card.phase === 'closed') {
    return <section>
      {card.outcome ? <p>Reported outcome · {card.outcome.value}</p> : <fieldset className="feedback">
        <legend>Which train did you take? (optional)</legend>
        <label>Transfer duration (optional)
          <select value={band} onChange={e=>setBand(e.target.value)}>
            <option value="">Skip duration</option><option value="under-12">Under 12 minutes</option>
            <option value="12-18">12–18 minutes</option><option value="over-18">Over 18 minutes</option>
          </select>
        </label>
        <div className="buttons">{[['original-boarded','Original boarded'],['backup-boarded','Backup boarded'],
          ['other','Other'],['unknown','Unknown']].map(([value,label])=><button key={value} className="secondary" disabled={busy}
            onClick={()=>send('outcome',{value,...(band && {durationBand:band})})}>{label}</button>)}</div>
      </fieldset>}
      <button disabled={busy} onClick={()=>act('sample')}>New sample journey</button>
      <EntryForm act={act} busy={busy}/>
    </section>;
  }
  return <details><summary>Manage journey</summary>
    <div className="buttons">
      {card.original.train !== card.monitored.train && <button disabled={busy} onClick={()=>monitor(card.original)}>Monitor original</button>}
      {card.enrolled && <button disabled={busy} onClick={()=>send('unenroll')}>Turn off alerts</button>}
      <button disabled={busy} onClick={()=>send('board')}>I boarded</button>
      <button className="secondary" disabled={busy} onClick={()=>send('end')}>End monitoring</button>
    </div>
  </details>;
}
