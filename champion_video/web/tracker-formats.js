// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Recognise headers, not filenames. A device name never implies a measurement or a unit.
export const normalize=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
 .replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const invalid=/\b(propuls\w*|mpv|mpp|mcpv|vmp|vmprop|ecc\w*|exc\w*|excent\w*|negative|descending|descent|lowering|loss|perte|perdida|power|puissance|potencia|rpe|accel\w*|force|fuerza|percent\w*|best|fastest|slowest|target|cible|duration|duree|fatigue|summary|aggregate|ratio|drop|relative|minimum|threshold|difference|variability|variacion|predicted|estimated|delta|deviation|variance|initial|final|last|first|median|mediane|set|serie)\b/;
export const forbidden=s=>{
 const h=normalize(s);
 return invalid.test(h)||/%/.test(s)||/\b(?:average|avg|mean) (?:average|avg|mean|peak|maximum|max)\b/.test(h)
  ||/\b(?:m|cm|mm|km|ft) s ?2\b/.test(h);
};
export const peakName=s=>/\b(peak|max|maximal|maximale|maximum|maxima|pic|pico|pv|vmax|pcv|vpeak|pvel|vpeakcon)\b/.test(normalize(s));
export const meanName=s=>/\b(mean|average|avg|moy|moyenne|media|promedio|mcv|mv|vmean|vmoy|mvel|vavg)\b/.test(normalize(s));
const speedName=s=>/\b(velocity|speed|vitesse|velocite|velocidad|vel|mcv|mv|vmean|vmoy|pv|pcv|vmax|vpeak|mvel|pvel|vavg)\b/.test(normalize(s));
export function unitOf(text){
 const s=normalize(text);
 const code=s.match(/\b(cm|mm|ft|m) (?:per )?(?:s|sec|s1|second|seconds|seconde|secondes)\b/);
 return code?code[1]+'/s':/\bkm (?:h|hr)\b/.test(s)?'km/h':null;
}
export function guess(head){
 const pick=fn=>{const hits=head.flatMap((h,i)=>fn(normalize(h),h)?[i]:[]);return hits.length===1?hits[0]:-1};
 const eq=re=>pick(h=>re.test(h));
 const first=(...rules)=>rules.map(eq).find(i=>i!==-1)??-1;
 return {
  avg:pick((h,s)=>!forbidden(s)&&!peakName(s)&&speedName(s)&&meanName(s)),
  peak:pick((h,s)=>!forbidden(s)&&!meanName(s)&&speedName(s)&&peakName(s)),
  rep:first(/^(rep|repetition|rep number|rep no|repetition number|rep in set|rep num|repnum|rep n|no rep|n rep|num rep|numero de repetition|repetition no|repeticion|numero de repeticion)$/, /^(rep index|repetition index|rep id)$/),
  set:first(/^(set id|serie id|set reference|reference|set uuid)$/, /^(set|set no|set number|set index|set num|setnum|set n|serie|no serie|numero de serie|n serie|serie number|set in workout)$/),
  exercise:first(/^(exercise|exercise name|exercice|mouvement|lift|movement|ejercicio)$/, /^(activity name|exercise id)$/),
  load:eq(/^(load|weight|poids|charge|bar weight|barbell weight|barbell load|external load|resistance|peso|carga|load weight|barweight)( kg| lb| lbs| kgs)?$/),
  date:first(/^(date|date de seance|session date|workout date|workout start time|training date|fecha|date time|set date|recorded)$/, /^(session|session id|workout id)$/),
  athlete:first(/^(athlete|athlete name|lifter|name|nom|user|user name|atleta|deportista)$/, /^(user id|athlete reference|athlete id)$/)
 };
}
export function headerAt(rows){
 let top=0,best=-1;
 rows.slice(0,50).forEach((row,i)=>{
  const g=guess(row);
  const repeated=row.slice(1).filter(c=>/^(?:rep|repetition|repeticion|r) ?\d+$/.test(normalize(c))).length;
  const n=6*(repeated>0&&repeated===row.length-1)+Object.values(g).filter(x=>x>=0).length+4*(g.avg>=0||g.peak>=0)+2*(g.rep>=0);
  if(n>best){top=i;best=n}
 });
 return top;
}
export function summaryOnly(headers,map){
 if(map.rep>=0)return false;
 return headers.some(c=>/^(reps|rep count|number of reps|total reps|repetitions|set mean velocity|average mean velocity|best rep|meilleure repetition|nombre de repetitions)$/.test(normalize(c)));
}
export function withUnits(head,body){
 const first=body[0];
 if(!first||!first.some(unitOf)||first.some(x=>x.trim()&&!/^(kg|kgs|lb|lbs|w|n|s|sec|m|cm|mm|ms|%|j|deg|m s 2|m s2|reps?)$/.test(normalize(x))&&!unitOf(x)))return {head,body};
 return {head:head.map((v,i)=>first[i]&&!unitOf(v)?v+' ('+first[i]+')':v),body:body.slice(1)};
}
// A table with one column per repetition may carry explicit metric rows.
export function transpose(table,offset){
 const header=table[offset],reps=header.slice(1).map(h=>normalize(h).match(/^(?:rep|repetition|repeticion|r) ?(\d+)$/)?.[1]);
 if(!reps.length||!reps.every(Boolean)||reps.length>80)return null;
 const measures=table.slice(offset+1).filter(row=>row.some(Boolean));
 if(measures.length>100||!measures.every(row=>row.length===header.length))return null;
 const labels=measures.map(row=>row[0]),g=guess(labels);
 if(g.avg<0&&g.peak<0)return null;
 return [['Rep',...labels],...reps.map((v,i)=>[v,...measures.map(row=>row[i+1])])];
}

// Offline snapshots only. No credentials, requests or arbitrary object flattening.
function requireValue(test,code='tableFormat'){if(!test)throw Error(code)}
function active(obj){
 requireValue(obj&&typeof obj==='object'&&!Array.isArray(obj));
 return !obj.deletedAt&&!obj.deleted;
}
function asList(x){requireValue(Array.isArray(x));return x}
function text(v=''){
 requireValue(typeof v==='string'||Number.isFinite(v));
 requireValue(String(v).length<=512,'tableSize');
 return String(v).trim();
}
function builder(){
 const head=['Athlete','Session','Exercise','Load (kg)','Set','Rep'],lines=[],seen=new Set();
 return {add(labels,values){
  requireValue(lines.length<19999,'tableSize');
  const fixed=labels.map(v=>text(v??''));
  requireValue(fixed[4]&&/^\d+$/.test(fixed[5]),'order');
  const id=JSON.stringify([fixed[4],fixed[5]]);
  requireValue(!seen.has(id),'order');seen.add(id);
  const row=new Map();
  for(const [key,value] of values){
   const name=text(key);
   if(!speedName(name)||forbidden(name)||!(peakName(name)||meanName(name)))continue;
   requireValue(!row.has(name),'columns');row.set(name,text(value??''));
   if(!head.includes(name))head.push(name);
   requireValue(head.length<=100,'tableSize');
  }
  lines.push({fixed,row});
 },finish(){
  requireValue(lines.length,'tableEmpty');requireValue(head.length>6,'metric');
  requireValue((lines.length+1)*head.length<=250000,'tableSize');
  return [head,...lines.map(({fixed,row})=>[...fixed,...head.slice(6).map(k=>row.get(k)??'')])];
 }};
}
function gymRows(items){
 const out=builder();
 for(const set of items){
  if(!active(set))continue;
  requireValue(set.reference&&Array.isArray(set.reps),'summary');
  requireValue(set.reps.length===set.repCount&&set.repCount>0,'wrongCount');
  const date=Number.isFinite(set.recorded)?new Date(set.recorded*1000).toISOString():set.recorded;
  for(const rep of set.reps){
   requireValue(active(rep),'order');
   out.add([set.athleteName||set.athleteReference,date,set.exerciseName||set.activityName,set.barWeight,set.reference,rep.REPNUM],Object.entries(rep));
  }
 }
 return out.finish();
}
function vitruveRows(items){
 const out=builder(),metrics=new Map(),units=new Map(),exercises=new Map(),workouts=[];
 for(const row of items){
  if(!active(row))continue;
  if(Array.isArray(row.blocks))workouts.push(row);
  else if(row.id&&row.group&&row.unitId&&row.name){requireValue(!metrics.has(row.id),"catalogs");metrics.set(row.id,row)}
  else if(row.id&&row.label){requireValue(!units.has(row.id),"catalogs");units.set(row.id,row.label)}
  else if(row.id&&row.name)exercises.set(row.id,row.name);
  else throw Error('catalogs');
 }
 requireValue(workouts.length&&metrics.size&&units.size,'catalogs');
 for(const workout of workouts){
  if(workout.isTemplate)continue;
  for(const b of asList(workout.blocks).filter(active))
  for(const group of asList(b.prescriptionsGroups).filter(active))
  for(const p of asList(group.prescriptions).filter(active))
  for(const s of asList(p.series).filter(active)){
   if(!s.repetitions?.length)continue;
   requireValue(s.id&&p.exerciseId);
   for(const r of asList(s.repetitions)){
    if(!active(r)||r.type==='eccentric')continue;
    requireValue(r.type==='concentric'&&(!r.serieId||r.serieId===s.id),'metric');
    const pairs=[];
    for(const val of asList(r.metricValues).filter(active)){
     requireValue((!val.serieId||val.serieId===s.id)&&(!val.repetitionId||val.repetitionId===r.id));
     const m=metrics.get(val.metricId);
     requireValue(m,'catalogs');
     if(m.group!=='Velocity'||forbidden(m.name)||forbidden(m.key))continue;
     const u=units.get(m.unitId);
     requireValue(u&&unitOf(u),'catalogs');
     pairs.push([text(m.name)+' ('+text(u)+')',val.value]);
    }
    out.add([workout.userId,s.startedAt||workout.startedAt||s.completedAt,exercises.get(p.exerciseId)||p.exerciseId,'',s.id,r.repNumber],pairs);
   }
  }
 }
 return out.finish();
}
export function jsonRows(files,source){
 if(!['gymaware','vitruve'].includes(source))throw Error('jsonBrand');
 const items=files.flatMap(doc=>{
  requireValue(doc&&typeof doc==='object'&&doc.ok!==false);
  const body=doc.data??doc;
  return Array.isArray(body)?body:[body];
 });
 requireValue(items.length<=20000,'tableSize');
 return source==='gymaware'?gymRows(items):vitruveRows(items);
}
