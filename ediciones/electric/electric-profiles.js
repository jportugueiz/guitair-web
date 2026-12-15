import {centers} from './instrument-fit.js?v=pickup-41';

// Factory bands only, in dB. User calibrations keep the literal band values.
// The two PAF transfers share the PB3 reference used by the physical voices.
const legacyBridge335=[0,0,0,0,.1,.1,-2.8,-1.2];
export const electricBands={
 42:[-0.4,-0.6,-0.5,-0.4,0.1,0.8,1.6,-0.3],
 4:[0,0,0,0,.2,-.8,-2.4,.1],
 // ES-335 bridge only. Audiofanzine, 5 paired Bridge DIs, see INSTRUMENTOS-REFERENCIAS-146.md.
 6:[0,.2,.4,.4,.3,-.3,-3.5,-.9],
 18:[0,0,0,0,0,-.2,-1.1,-.3], // measured production bridge, 4.46 kHz under 200k/470 pF
 19:[1.5,1.5,1,-.8,-1.5,-1.5,.1,.4],
 21:[-.6,-1.2,-1.2,-1.8,-2.3,.8,5.1,1],
 33:[-1.5,-.7,1.3,1,.3,-.4,-.6,-1],
 34:[-2.2,-1.9,-1.3,-.6,.8,.8,.4,-.8]
};
const flat=[0,0,0,0,0,0,0,0];
const fromSingle=[3,4.3,1.9,.4,-2.4,-3,-2.8,-1.7];
const physical={
 42:[electricBands[42],[-3.5,-5.1,-2.6,-0.7,2.9,4.3,3.1,1.8],[-3.1,-4.3,-1.5,0.5,4.0,4.3,1.6,-0.7],[-0.1,0.0,0.3,0.9,1.7,1.4,-1.2,-2.4],flat,flat],
 19:[electricBands[19],[-.5,-.8,-1,-1.1,-1.1,-.1,1.5,2.5],flat,fromSingle,flat,flat],
 21:[electricBands[21],[-3.3,-6.8,-4.8,-1.7,1.3,4.6,7.6,3.2],fromSingle.map(n=>-n),flat,flat,flat]
};
const previousTele=[-.6,-1.5,-1.5,-1.5,.4,1.5,1.5,-.3];
const equal=(a,b)=>a.every((g,i)=>Math.abs(g-b[i])<.01);
export function pickupBands(voice,values,source){
 const profiles=physical[voice];
 if(!profiles)return null;
 if(!profiles.some(p=>equal(p,values))&&!(voice===21&&equal(previousTele,values)))return null;
 return profiles[Number(source??0)]||values;
}

// Guitar-TECHS P3 recorded both pickups in parallel. Model the geometry of
// that recording ONLY here. The input selector and the saved rig are never
// rewritten. These are regularized octave fits, not inverses of string nulls.
const position={
 42:[-2.9,-4.1,-1.9,0.4,4.4,4.5,1.0,-0.7],
 18:[-2.1,-3,-1,1,4.2,2.8,-.8,-.8],
 19:[.2,.2,-.4,0,.4,.2,-.6,0],
 21:[-2.8,-4.1,-2.3,-.5,2.8,3.2,2.2,1.7],
 4:[-2.5,-3.5,-1.4,.8,4.3,3.8,-.7,-.4],
 6:[-2.5,-3.6,-1.5,.7,4.3,3.9,-.6,-.2],
 33:[-2.6,-3.6,-1.5,.7,4.3,3.9,-.6,-.2],
 34:[-3.6,-5.2,-2.9,-.5,3.6,3.9,2.3,2.3]
};
const keys=centers.map(hz=>'instrument_'+hz+'_db');
export function recordedInput(params){
 const v=params.instrument_voice;
 // Preserve the recorded-input transfer for previously saved factory rigs.
 const base=v===6&&equal(legacyBridge335,keys.map(k=>params[k]))?legacyBridge335:electricBands[v];
 if(!base||params.bypass||Number(params.instrument_source||0)!==0||
    !equal(base,keys.map(key=>params[key])))return params;
 const result={...params,instrument_source:6};
 // For Strat, Tele and Fulgor 6 the spatial term replaces the live-source residual.
 // For all other models it adds to the pickup or original design response.
 const tone=v===19||v===21||v===42?flat:base;
 keys.forEach((key,i)=>{result[key]=Math.round(10*(tone[i]+position[v][i]))/10;});
 return result;
}
