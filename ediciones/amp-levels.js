// Ganancia fija posterior al motor 208v. DI de 60 s a 48 kHz, controles centrales,
// entrada original y micrófono directo. Referencia antes del refuerzo final de salida: -32.7 LUFS integrados.
// Una entrada por pedalera porque Clean no utiliza el mismo material en las tres.
const trimDb={
 acoustic:{0:-4.322, 8:-7.432, 9:-6.43, 10:-7.458, 14:-7.445, 19:-4.614, 20:-6.001, 21:-5.96, 29:-1.272},
 bass:{0:-8.353, 11:-9.25, 12:-9.281, 13:-11.712, 15:-7.723, 22:-10.007, 23:-11.911, 24:-18.153, 25:-11.987, 28:-0.066},
 electric:{0:-5.53, 1:-17.685, 2:-17.461, 3:-13.36, 4:-6.556, 5:-0.923, 6:-0.886, 7:-9.583, 16:-4.276, 17:-11.455, 18:-13.896, 26:-4.832, 27:-11.749},
};
export function ampLevel(params,edition){
 if(!params?.amp_enabled||params.bypass)return 1;
 return 10**((trimDb[edition]?.[params.amp_type]??0)/20);
}

// Apply the +6.02 dB only after effects, without driving the amplifier or
// Órbita harder. A separate dry path preserves exact unity in bypass.
export function loudSample(x){
 const y=2*x, a=Math.abs(y)
 return a<=.8 ? y : Math.sign(y)*(.8+.13*Math.tanh((a-.8)/.13))
}
let boostCurve
export function ampMonitor(ctx,source,destination,params){
 if(!boostCurve)boostCurve=Float32Array.from({length:32769},(_,i)=>loudSample((i-16384)/16384))
 const wet=ctx.createGain(),dry=ctx.createGain(),protect=ctx.createWaveShaper()
 protect.curve=boostCurve
 const enabled=p=>Number(!!p.amp_enabled&&!p.bypass)
 let value=enabled(params)
 wet.gain.value=value;dry.gain.value=1-value
 source.connect(dry).connect(destination)
 source.connect(protect).connect(wet).connect(destination)
 return p=>{
  const next=enabled(p)
  if(next===value)return
  value=next
  const t=ctx.currentTime
  wet.gain.setTargetAtTime(value,t,.008)
  dry.gain.setTargetAtTime(1-value,t,.008)
 }
}
