// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {summary,scaleOf,kept} from './metrics.js';

// Perturb both frame boundaries, using the real PTS and tracked heights.
// This is local sensitivity, never a confidence interval for the sensor.
export function frameSensitivity(state,info,r,estimate){
 const scale=estimate?.scale??scaleOf(state);
 if(!scale||!r||!kept(r)||r.push<1||r.top+1>=info.pts.length||r.top-r.push<4)return null;
 const values=[];
 for(const a of [-1,0,1])for(const b of [-1,0,1]){
  const sample=summary(state,info,{...r,push:r.push+a,top:r.top+b});
  if(!sample.height||sample.weak)return null;
  const up=sample.up+(estimate?.shift||0);
  if(!(up>0))return null;
  values.push(sample.height*scale/up);
 }
 return {low:Math.min(...values),high:Math.max(...values)};
}
