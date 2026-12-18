// Labels and deadlines transcribed from evidence/06/expectations.md; never inferred from decisions.
import { evaluate, type Action, type Decision } from '../domain/decision.js';
import { ObservationLog } from '../domain/history.js';
import { millis, MINUTE, type StationCall, type Observation } from '../domain/model.js';
import { at, backup, change, events, inbound, onward, prediction, trip } from '../fixtures/ndls.js';

type Point = {
  id:string; clock:string; records:Observation[]; action:Action; gap:number|null; backup:string|null;
  deadline?:string; continued?:boolean; repeat?:boolean; extra?:number; unknownBoarding?:boolean;
  candidates?:StationCall[]; reason?:string; version?:number;
};
const keep='Keep the original plan', prepare='Prepare the backup now', tight='Keep the booking and check a backup';
const verify='Verify the named train', later='Check a later service', ask='Did you board?';
const a=(time:string, source='18:11')=>prediction('A-'+time,inbound,time,source);
const b=(time:string, source='18:11')=>prediction('B-'+time,onward,time,source);
const pairs=(arrival:string)=>[a(arrival),b('18:40')];
const points:Point[]=[
  {id:'Q01',clock:'18:10',records:[events.A1,events.B1],action:keep,gap:28,backup:null,deadline:'18:22',version:1},
  {id:'Q02',clock:'18:11',continued:true,records:[events.A2],action:prepare,gap:8,backup:'C',deadline:'18:22',version:2},
  {id:'Q03',clock:'18:12',continued:true,repeat:true,records:[{...events.A2,ingestedAt:at('18:12')}],action:prepare,gap:8,backup:'C',version:2},
  {id:'Q04',clock:'18:13',continued:true,records:[events.B2],action:keep,gap:28,backup:null,deadline:'18:42',version:3},
  {id:'Q05',clock:'18:14',continued:true,repeat:true,records:[events['B-late']],action:keep,gap:28,backup:null,version:3},
  {id:'Q06',clock:'18:11',records:pairs('18:28'),action:tight,gap:12,backup:'C',deadline:'18:22'},
  {id:'Q07',clock:'18:11',records:pairs('18:22'),action:tight,gap:18,backup:'C',deadline:'18:22'},
  {id:'Q08',clock:'18:11',records:pairs('18:21'),action:keep,gap:19,backup:null,deadline:'18:22'},
  {id:'Q09',clock:'18:11',records:pairs('18:21'),extra:5,action:tight,gap:19,backup:'C',deadline:'18:17'},
  {id:'Q10',clock:'18:20',records:[a('18:32','18:20'),b('19:00','18:10')],action:verify,gap:null,backup:null,reason:'B: report expired'},
  {id:'Q11',clock:'18:11',records:[a('18:32')],action:verify,gap:null,backup:null,reason:'B: timetable only'},
  {id:'Q12',clock:'18:11',records:[a('18:32'),b('19:00','18:10'),change(onward,'cancelled','18:11')],action:later,gap:null,backup:'C'},
  {id:'Q13',clock:'18:11',records:[...pairs('18:32'),change(onward,'departed','18:11')],unknownBoarding:true,action:ask,gap:null,backup:null},
  {id:'Q14',clock:'18:11',records:[...pairs('18:32'),change(backup,'cancelled')],candidates:[backup,{...backup,train:'E',station:'DLI'}],action:prepare,gap:8,backup:null,deadline:'18:22'}
];
const warnings=new Set<Action>([prepare,tight,later,'Check a later backup']);
function label(action:Action) {
  if(warnings.has(action))return 'warning';
  if(action===keep || action==='Keep monitoring the selected backup')return 'nonwarning';
  return 'unknown';
}
let history=new ObservationLog(), previous:Decision|undefined, firstWarning:string|undefined;
let positives=0, negatives=0, unknown=0, unknownCorrect=0, predictedUnknown=0, falseWarnings=0, missed=0;
let scored=0, failures=0, episodeWarnings=0;
const leads:number[]=[];
console.log('# Replay scorecard\n');
console.log('Synthetic NDLS planning decisions, 18 December 2026, Asia/Kolkata. See [prelabels and scoring rules](expectations.md). Reproduce with `npm run scorecard --silent`.\n');
console.log('| ID | Clock IST | Expected | Observed | Gap min | Backup | v | First warning IST | Deadline IST | Notice min | Check |');
console.log('|---|---|---|---|---:|---|---:|---|---|---|---|');
for(const p of points){
  if(!p.continued){history=new ObservationLog(); previous=undefined;firstWarning=undefined;}
  for(const observation of p.records)history.append(observation);
  const d=evaluate({trip:{...trip,extraMinutes:p.extra ?? 0,boarding:p.unknownBoarding?'unknown':'still-inbound'},
    history,asOf:at(p.clock),previous,candidates:p.candidates ?? [backup]});
  const actual=label(d.action),expected=label(p.action);
  if(actual==='warning')firstWarning ??= p.clock;
  else firstWarning=undefined;
  if(p.id<='Q05' && actual==='warning' && d.version!==previous?.version)episodeWarnings++;
  previous=d;
  const train=d.backup?.call.train ?? null;
  const passes=p.action===d.action && p.backup===train && p.gap===d.gapMinutes &&
    (!p.version || d.version===p.version) && (!p.reason || d.reason===p.reason) &&
    (!d.backup || (d.backup.basis==='scheduled to verify' && d.backup.seats==='unknown')) &&
    (p.id!=='Q14' || (!!d.noBackupReason && d.enquiry));
  if(!passes)failures++;
  if(!p.repeat){
    scored++; positives+=Number(expected==='warning'); negatives+=Number(expected==='nonwarning');
    unknown+=Number(expected==='unknown'); predictedUnknown+=Number(actual==='unknown');
    unknownCorrect+=Number(expected==='unknown' && d.action===p.action);
    missed+=Number(expected==='warning' && actual!=='warning');
    falseWarnings+=Number(expected==='nonwarning' && actual==='warning');
  }
  let notice=p.repeat?'repeat':!firstWarning?'no warning':'no valid deadline';
  if(!p.repeat && firstWarning && p.deadline){
    const minutes=(millis(at(p.deadline))-millis(at(firstWarning)))/MINUTE;
    leads.push(minutes);notice=String(minutes);
  }
  console.log('| '+[p.id,p.clock,p.action,d.action,d.gapMinutes ?? '—',train ?? '—',d.version,firstWarning ?? '—',
    p.deadline ?? '—',notice,passes?'PASS':'FAIL'].join(' | ')+' |');
}
console.log('\nFalse warnings: **'+falseWarnings+'/'+negatives+'** labelled nonwarning points. Missed warnings: **'+missed+'/'+positives+
  '** labelled warning points. Unknown decisions: **'+predictedUnknown+'/'+scored+'** scored points; correctly handled expected unknowns: **'+unknownCorrect+'/'+unknown+'**.');
console.log('\n'+(points.length-failures)+'/'+points.length+' exact checks. Q03 and Q05 test invariance and are excluded from rate denominators. Q01–Q05 produced '+episodeWarnings+' distinct warning version(s).');
console.log('\nValid warning/deadline pairs: '+leads.length+'/'+positives+' labelled warnings. Signed notice values in row order: '+leads.join(', ')+
  ' minutes. Q12 has a confirmed cancellation and no usable original departure deadline. These are decision timestamps; delivery, passenger exposure and real boarding are unmeasured.');
if(failures || episodeWarnings!==1)process.exitCode=1;
