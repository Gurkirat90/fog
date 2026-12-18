// Offline research stimuli. Both workflows read the same facts. No study routes in the passenger API.
import {readFile,writeFile} from 'node:fs/promises';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Assessment,time} from '../dist/web/Assessment.js';
import {evaluate} from '../dist/domain/decision.js';
import {ObservationLog} from '../dist/domain/history.js';
import {at,inbound,onward,backup,trip,prediction} from '../dist/fixtures/ndls.js';
const css=await readFile('web/style.css','utf8');
const chapters=[];
for(const [id,clock,bSource,arrival,departure,early,wrong,eligible,earlyTrain,eligibleTrain] of [
  ['A','18:11','18:10','18:32','18:40','18:47','19:05','19:25','D','C'],
  ['B','18:31','18:30','18:52','19:00','19:07','19:25','19:45','C','D']
]){
  const candidates=[{...backup,train:earlyTrain,scheduled:at(early)},
    {...backup,train:'E',station:'DLI',scheduled:at(wrong)},
    {...backup,train:eligibleTrain,scheduled:at(eligible)}];
  const history=new ObservationLog([prediction('A',inbound,arrival,clock),prediction('B',onward,departure,bSource)]);
  const d=evaluate({trip,history,candidates,asOf:at(clock)});
  const link=(page,label)=>'<a href="#'+id+'-'+page+'">'+label+'</a>';
  const nav='<nav>'+link('inbound','Inbound status')+link('onward','Onward status')+link('lookup','Look up later departures')+'</nav>';
  const mast='<div class="mast"><span class="tag">Demo journey</span><span>18 December 2026 · '+clock+' IST</span></div>';
  const add=(name,content)=>chapters.push('<section class="sheet" id="'+id+'-'+name+'"><article>'+mast+content+'</article></section>');
  const advice=renderToStaticMarkup(createElement(Assessment,{d})).replace(/href="https:[^"]*"/g,'href="#'+id+'-enquiry"');
  add('fog',advice+nav);
  for(const [key,title] of [['inbound','Inbound arrival'],['onward','Onward departure']]){
    const leg=d.legs[key];
    add(key,'<h1>'+title+'</h1><p>Train '+leg.call.train+' · '+leg.call.station+' · Platform '+leg.platform+
      '</p><p>Predicted '+time(leg.instant)+' IST · Report age '+leg.ageMinutes+' min</p><p>Booked A to B, NDLS to DEMO-EAST. Estimated transfer 12–18 minutes.</p>'+nav);
  }
  add('lookup','<h1>Later departures</h1><p>18 December · synthetic timetable · seats unknown</p><ul>'+
    candidates.map(c=>'<li>Train '+c.train+' · '+c.station+' → '+c.destination+' · '+time(c.scheduled)+' IST · Platform '+c.platform+'</li>').join('')+
    '</ul>'+link('enquiry','Check availability')+nav);
  add('enquiry','<h1>Availability enquiry</h1><p>Seat availability is unknown for these synthetic services. Your reservation remains held.</p><p>Use the browser’s Back control to return.</p>');
}
const menu=['A','B'].map(id=>'<p><a href="#'+id+'-fog">Fog '+id+'</a> · <a href="#'+id+'-inbound">Manual '+id+'</a></p>').join('');
await writeFile('evidence/06/study-materials.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fog Mode · study materials</title><style>'+
  css+' .sheet{display:none}.sheet:target{display:block}main:has(.sheet:target) .launcher{display:none} nav{display:grid;gap:12px;margin-top:20px}a{color:#204b48}</style><main><header><b class="brand">Fog Mode</b><span>Synthetic study</span></header><section class="launcher"><h1>Assigned task</h1>'+menu+'</section>'+chapters.join('\n')+'</main></html>\n');
