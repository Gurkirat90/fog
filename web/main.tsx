import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Card } from '../app/journey.js';
import { EntryForm, Lifecycle } from './Lifecycle.js';
import { Assessment, day, time, Why } from './Assessment.js';
import { Explore } from './Explore.js';
import { PREDICTION_LIFETIME_MINUTES } from '../domain/model.js';
import { request, RequestError, saveCard, savedCard, forgetCard, type Act, type Saved } from './client.js';
import './style.css';

function focus(id:string) { requestAnimationFrame(()=>document.getElementById(id)?.focus()); }
function App() {
  const [card,setCard] = useState<Card|null>(null);
  const [preview,setPreview] = useState<Card|null>(null);
  const [busy,setBusy] = useState(true);
  const [loaded,setLoaded] = useState(false);
  const [error,setError] = useState('');
  const [offline,setOffline] = useState(false);
  const [saved,setSaved] = useState<Saved|null>(null);
  const [now,setNow] = useState(Date.now);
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
  return <main><header><span className="brand">Fog Mode</span><span>Rail connection monitor</span></header>
    <div className="sr" role="status">{loaded && d && !preview ? (offline?'Saved assessment. ':'')+d.action : ''}</div>
    {!loaded ? <section className="entry"><h1>Loading journey…</h1></section> :
    preview && card && !offline ? <Explore base={preview} current={card} busy={busy} act={act}
      close={()=>{setPreview(null);focus('explore');}}/> :
    !d || !card ? <section className="entry"><p className="eyebrow">New Delhi · NDLS</p>
      <h1>Check your<br/>connection.</h1>
      <p>{offline?'Connection unavailable. There is no saved assessment for this session.':'Follow two trains through a simulated winter transfer at New Delhi.'}</p>
      <button disabled={busy || offline} onClick={()=>act('sample')}>Try a sample journey <span aria-hidden="true">→</span></button>
      <EntryForm act={act} busy={busy || offline}/>
    </section> : <article>
      {offline && saved && <div className="offline"><strong>{stale?'Stale saved assessment':'Saved assessment'} · offline or refresh unavailable</strong>
        <p>Saved {new Date(saved.savedAt).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})} IST · {Math.floor(elapsed)} min ago. Reconnect to verify current status.</p></div>}
      <div className="mast"><span className="tag">{d.label}</span><span>{day(d.assessedAt)} · IST</span></div>
      <Assessment d={d} previous={card.previous} elapsed={elapsed} live={!offline && card.phase!=='closed'} card={card} act={act} busy={busy}/>
      <Why card={card}/>
      {!offline && card.phase!=='closed' && <button className="secondary explore-link" id="explore" onClick={()=>setPreview(card)}>Explore time and walking allowance <span aria-hidden="true">→</span></button>}
      <section className="controls"><span>{card.enrolled ? card.channel+' alerts enabled':'Alerts off'}</span>
        {!offline && card.phase!=='closed' && <div className="buttons">
          {!card.enrolled && <button className="secondary" disabled={busy} onClick={()=>act('enroll')}>Enable {card.channel.toLowerCase()} alerts</button>}
          {(card.phase==='ready' || card.canResume) && <button disabled={busy} onClick={()=>act('start')}>{card.canResume?'Resume monitoring':'Start replay'}</button>}</div>}
        {card.phase!=='ready' && <strong>{card.phase==='closed'?'Journey closed':card.phase==='running'?'Replay running':'Replay complete'}</strong>}
      </section>
      <footer><span>Synthetic timetable · {time(d.assessedAt)} IST</span><span>Decision v{d.version} · {card.event}</span></footer>
      {!offline && <Lifecycle key={card.id+'/'+card.run} card={card} act={act} busy={busy}/>}
      <details><summary>Journey reference</summary><code>{card.id}</code></details>
    </article>}
    {error && <p className="error" role="alert">{error}</p>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
if ('serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(()=>{});
