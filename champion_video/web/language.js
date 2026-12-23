// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Language is a display preference. It never enters video state or RepOne records.
import {english} from './english.js';
const preference='atelier:language';
let active='fr';
try{if(globalThis.localStorage?.getItem(preference)==='en')active='en'}catch{}

export const language=()=>active;
export const locale=()=>active==='en'?'en-CA':'fr-CA';
export function setLanguage(value){
 if(!['fr','en'].includes(value))return false;
 active=value;
 try{globalThis.localStorage?.setItem(preference,active)}catch{}
 return true;
}
export function t(key){
 return active==='en' && Object.hasOwn(english,key)?english[key]:key;
}
export function formatNumber(value,d=2){
 return Number.isFinite(value)?value.toFixed(d).replace('.',active==='en'?'.':','):'—';
}
export function localMessage(value){
 if(typeof value!=='string'||active!=='en')return value;
 const row=value.match(/^(.+ à la ligne) (\d+)(.*)$/);
 if(row)return t(row[1])+' '+row[2]+row[3];
 return t(value);
}

// Fixed presentation tables only. Keys, enum codes, exercise names and annotations are never translated in storage.
function translated(value){
 if(Array.isArray(value))return value.map(translated);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,translated(v)]));
 return t(value);
}
export function labelsFor(table){
 return Object.defineProperties({},Object.fromEntries(Object.entries(table).map(([id,value])=>
  [id,{enumerable:true,get:()=>translated(value)}])));
}

// Capture the shell once, before video content or any athlete data is loaded.
// Only initial labels and accessible descriptions belong to this binding.
export function installLanguagePicker(refresh){
 const select=document.querySelector('#language'),bindings=[];
 const attrs=['aria-label','title','placeholder'];
 const walk=el=>{
  if(el===select||el.matches('script,svg,style'))return;
  for(const attr of attrs)if(el.hasAttribute(attr)){
   const raw=el.getAttribute(attr);
   bindings.push(()=>el.setAttribute(attr,t(raw)));
  }
  for(const child of el.childNodes){
   if(child.nodeType===1)walk(child);
   else if(child.nodeType===3&&child.data.trim()){
    const raw=child.data,key=raw.trim();
    bindings.push(()=>{child.data=raw.replace(key,t(key))});
   }
  }
 };
 walk(document.documentElement);
 function render(){
  document.documentElement.lang=locale();
  select.value=language();
  for(const apply of bindings)apply();
 }
 render();
 select.addEventListener('change',()=>{
  if(!setLanguage(select.value))return;
  render();
  refresh();
 });
}
