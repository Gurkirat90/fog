import React, { useEffect, useLayoutEffect, useState } from 'react';
import type { Card as CardT } from '../app/journey.js';
import type { Decision } from '../domain/decision.js';
import { Assessment, time } from './Assessment.js';
import { request, remember, remembered, type Act } from './client.js';
import { Badge } from './components/ui/badge.js';
import { Button } from './components/ui/button.js';
import { Card, CardContent } from './components/ui/card.js';
import { Checkbox } from './components/ui/checkbox.js';
import { Label } from './components/ui/label.js';
import { Separator } from './components/ui/separator.js';
import { Slider } from './components/ui/slider.js';

export function Explore({base,current,close,act,busy}:{base:CardT;current:CardT;close:()=>void;act:Act;busy:boolean}) {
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
  return <Card className="exploration shadow-[0_10px_15px_-3px_rgb(0_0_0/.1)]"><CardContent className="p-6 md:p-8">
    <div className="sticky top-2.5 z-[2] flex items-center justify-between gap-2 bg-[#fdeef0] rounded-full p-1.5 pl-4.5 mb-4.5"><strong className="text-[.85rem] text-destructive">Preview — your trip is unchanged</strong><Button type="button" variant="secondary" size="sm" className="rounded-full" onClick={close}>Back to current status</Button></div>
    <Badge className="uppercase tracking-wider">{base.decision.label}</Badge>
    <h2 tabIndex={-1} id="explore-heading" className="text-[1.55rem] font-bold tracking-tight mt-3 mb-2">Explore this transfer</h2>
    <p className="text-muted-foreground">See what Fog Mode said at an earlier time, or try a longer walking allowance. Nothing here changes your trip until you apply it below.</p>
    <Separator className="my-5"/>
    <div className="grid gap-5">
      <div className="grid gap-2.5">
        <div className="flex justify-between gap-3"><Label htmlFor="extra">Extra walking minutes</Label><strong>+{extra} min</strong></div>
        <Slider id="extra" aria-label="Extra walking minutes" min={0} max={Math.max(30,extra)} step={1} value={[extra]}
          aria-valuetext={extra+' extra minutes'} onValueChange={v=>setExtra(v[0] ?? 0)}/>
        {saved !== null && saved !== extra && <Button type="button" variant="secondary" className="justify-self-start" onClick={()=>setExtra(saved)}>Try saved +{saved} min</Button>}
      </div>
      <div className="grid gap-2.5">
        <div className="flex justify-between gap-3"><Label htmlFor="scrub">Reports known by</Label><strong>{time(asOf)} IST</strong></div>
        <Slider id="scrub" aria-label="Reports known by" min={first} max={end} step={60000} value={[instant]} disabled={first===end}
          aria-valuetext={time(asOf)+' IST'} onValueChange={v=>setInstant(v[0] ?? end)}/>
        {first===end && <small className="text-muted-foreground">Only the initial assessment is available.</small>}
      </div>
    </div>
    <Separator className="my-5"/>
    <p className="sr-only" role="status">{ready && result ? "Preview at "+time(asOf)+" IST. "+result.decision.action+". "+result.decision.reason : ""}</p>
    <div aria-busy={!ready && !error}>{error ? <p role="alert" className="bg-[#fdf6e0] border border-[#ecd28f] rounded-md p-3.5 text-[#6b4e08]">{error}</p> : ready && result ?
      <Assessment d={result.decision}/> : <p className="text-muted-foreground">Calculating preview…</p>}</div>
    <Separator className="my-5"/>
    <section><h2 className="text-[1.55rem] font-bold tracking-tight mb-2">Current journey allowance</h2><p className="text-muted-foreground">Apply +{extra} min to the current trip. The selected report time is for preview only.</p>
      <div className="flex items-center gap-2.5 min-h-11 my-2.5">
        <Checkbox id="reuse" checked={reuse} onCheckedChange={v=>setReuse(v===true)}/>
        <Label htmlFor="reuse">Offer this allowance on my next journey on this device</Label>
      </div>
      {changed && <p className="text-muted-foreground">The current journey changed. Return to current status to start a new preview.</p>}
      <Button type="button" disabled={!ready || changed || busy} onClick={async ()=>{
        const issue=await act('allowance',{tripId:base.id,run:base.run,extraMinutes:extra,preferenceVersion:base.preferenceVersion});
        if(!issue){remember(reuse?extra:null);close();}
      }}>Use this allowance</Button></section>
  </CardContent></Card>;
}
