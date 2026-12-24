// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {colourHint,loadBreakdown,parseMass,readBands,sideMass} from '../champion_video/web/load-estimate.js';

const block=(mass,qty=1)=>({mass,qty});
const side=(...plates)=>({plates,empty:false});
const none={plates:[],empty:true};
const example=(changes={})=>({unit:'kg',bar:20,collar:'ipf',sides:[side(block(25,2),block(20),block(5)),side()],same:true,...changes});
const total=changes=>loadBreakdown(example(changes)).total;

test('Load · a small or green disc is never assigned a weight by default',()=>{
 assert.equal(colourHint('yellow','kg'),15);
 assert.equal(colourHint('blue','kg'),20);
 assert.equal(colourHint('red','kg'),25);
 for(const name of ['yellow','blue','red','green','other','gray']){
  assert.equal(colourHint(name,'lb'),null);
  assert.equal(colourHint(name,''),null);
 }
 assert.equal(colourHint('green','kg'),null);
 assert.equal(colourHint('other','kg'),null);
});

test('Load · collars, bar and plate masses are separate',()=>{
 assert.equal(total({}),175);
 assert.equal(total({collar:'none'}),170);
 assert.equal(total({collar:'clips',collarValue:.25}),170.5);
 assert.equal(total({collar:'pair',collarValue:.5}),170.5);
 assert.equal(total({collar:'pair',collarValue:5}),175);
 assert.equal(total({unit:'lb',bar:45,collar:'none',sides:[side(block(45,4),block(25)),side()]}),455);
});

test('Load · never infer the opposite side or discard its contents',()=>{
 assert.equal(total({same:false}),null);
 assert.equal(total({same:false,sides:[side(block(25)),side(block(20))]}),70);
 assert.equal(total({same:true,sides:[side(block(25)),side(block(20))]}),null);
 assert.equal(total({same:false,sides:[none,none],collar:'none'}),20);
 assert.equal(total({same:false,sides:[none,side()]}),null);
 assert.equal(sideMass({empty:true,plates:[block(20)]}),null);
 assert.equal(sideMass(side(block(25,3),block(1.25))),76.25);
});

test('Load · malformed, incomplete and out-of-range values cannot be staged',()=>{
 for(const x of ['',null,true,0,'2kg','2500','1.2509','-5','1e2','0.0001','1,2,3'])assert.equal(parseMass(x),null);
 assert.equal(parseMass(',25'),.25);
 assert.equal(parseMass(' 1,25 '),1.25);
 assert.equal(parseMass('2.50'),2.5);
 for(const bar of [0,null,NaN,Infinity,'20',-42,.0001])assert.equal(total({bar}),null);
 for(const qty of [0,null,'2',1.2,Infinity,-1,101])assert.equal(sideMass(side(block(25,qty))),null);
 for(const x of [{unit:''},{collar:''},{unit:'lb'},{collar:'pair'},{collar:'clips',collarValue:-3},{sides:[side(block(25,30)),side()]}])assert.equal(total(x),null);
});

function picture(colour,width=48,height=30){
 const data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...colour(x,y),255],4*(x+y*width));
 return {data,width,height};
}
const red=[207,37,48],blue=[43,76,148],green=[45,160,88],yellow=[248,221,32],gray=[42,43,48];
test('Load · horizontal, reversed and vertical scans read colours in order',()=>{
 const horizontal=picture((x,y)=>y===14?gray:[red,blue,green,yellow][Math.floor(x/12)]);
 const labels=(im,a,b)=>readBands(im,a,b).bands.map(r=>r.label);
 assert.deepEqual(labels(horizontal,[0,14],[47,14]),['red','blue','green','yellow']);
 assert.deepEqual(labels(horizontal,[47,14],[0,14]),['yellow','green','blue','red']);
 const vertical=picture((x,y)=>y<10?gray:y<20?red:blue);
 assert.deepEqual(labels(vertical,[20,0],[20,29]),['red','blue']);
});

test('Load · ambiguous edges and narrow shadows do not create extra quantities',()=>{
 const im=picture(x=>x===18?gray:x<35?red:gray);
 assert.equal(readBands(im,[0,15],[47,15]).bands.length,1);
 assert.deepEqual(readBands(picture(()=>gray),[0,0],[40,20]).bands,[]);
 assert.equal(readBands(im,[0,0],[4,4]).error,'short');
 assert.equal(readBands(im,[-1,0],[33,17]).error,'frame');
 const noisy=picture(x=>Math.floor(x/6)%2?yellow:blue,180,18);
 assert.equal(readBands(noisy,[0,9],[179,9]).error,'noisy');
});
