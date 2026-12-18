import React, { useEffect, useLayoutEffect, useState } from 'react';
import type { Card } from '../app/journey.js';
import type { Decision } from '../domain/decision.js';
import { Assessment, time } from './Assessment.js';
import { request, remember, remembered, type Act } from './client.js';

export function Explore({base,current,close,act,busy}:{base:Card;current:Card;close:()=>void;act:Act;busy:boolean}) {
  useLayoutEffect(()=>{document.getElementById('explore-heading')?.focus();},[]);
  const first = Date.parse(base.firstInstant);
  const end = Date.parse(base.decision.assessedAt);
  const [instant,setInstant] = useState(end);
  const [extra,setExtra] = useState(base.extraMinutes);
  const [saved] = useState(remembered);
  const [reuse,setReuse] = useState(saved !== null);
  const [result,setResult] = useState<{key:string;decision:Decision}|null>(null);
  const [error,setError] = useState('');
  const asOf = new Date(instant).toISOString();
  const key = asOf+'/'+extra;
  useEffect(()=>{
    const controller = new AbortController();
    setError('');
    request<Decision>('preview','POST',{tripId:base.id,run:base.run,asOf,extraMinutes:extra},controller.signal)
      .then(decision=>{if(!controller.signal.aborted)setResult({key,decision});})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[asOf,extra,base.id,base.run,key]);
  const ready = key === result?.key;
  const changed = base.preferenceVersion !== current.preferenceVersion || current.phase === 'closed';
  return <article className="exploration">
    <div className="preview-bar"><strong>Preview · read only</strong><button className="secondary" onClick={close}>Back to current status</button></div>
    <span className="tag">{base.decision.label}</span>
    <h2 tabIndex={-1} id="explore-heading">Explore this transfer</h2>
    <p>Explore synthetic reports from {base.original.serviceDate} or try a different walking time.</p>
    <div className="sliders">
      <label htmlFor="extra">Extra walking minutes <strong>+{extra} min</strong></label>
      <input type="range" id="extra" min={0} max={Math.max(30,extra)} value={extra} aria-valuetext={extra+' extra minutes'} onChange={e=>setExtra(Number(e.target.value))}/>
      {saved !== null && saved !== extra && <button className="secondary" onClick={()=>setExtra(saved)}>Try saved +{saved} min</button>}
      <label htmlFor="scrub">Reports known by <strong>{time(asOf)} IST</strong></label>
      <input type="range" id="scrub" min={first} max={end} step={60000} value={instant} disabled={first===end} aria-valuetext={time(asOf)+' IST'} onChange={e=>setInstant(Number(e.target.value))}/>
      {first===end && <small>Only the initial assessment is available.</small>}
    </div>
    <p className="sr" role="status">{ready && result ? "Preview at "+time(asOf)+" IST. "+result.decision.action+". "+result.decision.reason : ""}</p>
    <div aria-busy={!ready && !error}>{error ? <p role="alert">{error}</p> : ready && result ?
      <Assessment d={result.decision}/> : <p>Calculating preview…</p>}</div>
    <section className="apply"><h2>Current journey allowance</h2><p>Apply +{extra} min to the current trip. The selected report time is for preview only.</p>
      <label className="check"><input type="checkbox" checked={reuse} onChange={e=>setReuse(e.target.checked)}/>Offer this allowance on my next journey on this device</label>
      {changed && <p>The current journey changed. Return to current status to start a new preview.</p>}
      <button disabled={!ready || changed || busy} onClick={async ()=>{
        const issue=await act('allowance',{tripId:base.id,run:base.run,extraMinutes:extra,preferenceVersion:base.preferenceVersion});
        if(!issue){remember(reuse?extra:null);close();}
      }}>Use this allowance</button></section>
  </article>;
}
