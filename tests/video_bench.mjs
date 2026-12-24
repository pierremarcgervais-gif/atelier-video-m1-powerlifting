// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {benchIndex,secondEffort,benchPanel} from '../champion_video/web/bench-review.js';

const info={pts:Array.from({length:3200},(_,i)=>i/30),h:540};
function series(n){
 const segments=Array.from({length:n},(_,i)=>({start:60*i,push:60*i+16,top:60*i+34,status:'review'}));
 const points=info.pts.map((_,i)=>[0,i%60===16?260:110,.95]);
 return {lift:'bench',segments,points};
}
test('Bench · long-set jumps and short presses stay separate',()=>{
 const state=series(41);
 state.segments[26].status='short';
 const report=benchIndex(state,info);
 assert.equal(report.retained,40);
 assert.deepEqual(report.jumps,[0,4,9,14,19,24,29,34,39,40]);
 assert.deepEqual(report.short,[26]);
 assert.deepEqual(report.gaps,[]);
 assert.equal(benchIndex({...state,lift:'squat'},info),null);
});
test('Bench · a second effort needs a return without a tracking gap',()=>{
 const state=series(5),last=state.segments.at(-1);
 last.status='short';
 const n=last.top;
 [178,184,200,216,216,210,190,173,143,121,110,102,114,146,180].forEach((y,i)=>state.points[n+i][1]=y);
 const orig=JSON.stringify(state);
 assert.deepEqual(secondEffort(state,info,4),{turn:n+3,again:n+11});
 assert.equal(JSON.stringify(state),orig);
 state.points[n+4]=null;
 assert.equal(secondEffort(state,info,4),null);
 state.points[n+4]=[0,260,1];
 assert.equal(secondEffort(state,info,4),null);
});
test('Bench · a long gap can be inspected without inventing a press',()=>{
 const state=series(10);
 state.segments.splice(3,1);
 assert.deepEqual(benchIndex(state,info).gaps,[{i:3,frame:154,seconds:4}]);
 const view=benchPanel({state,info,id:'B',index:0},{btn:(act,name,args)=>args,lang:(f,e)=>e,fmt:String,group:(h,b)=>h+b});
 assert.match(view,/9 \/ 9/);
 assert.match(view,/data-f="154" data-slot="B"/);
 assert.equal(state.segments.length,9);
});
test('Bench · timing-only clips and singles can be reviewed without position data',()=>{
 const state=series(1);
 state.segments[0].status='partial';
 state.points=[];
 assert.equal(secondEffort(state,info,0),null);
 assert.equal(benchIndex(state,info).retained,0);
 assert.equal(benchIndex({...state,segments:[]},info),null);
});
