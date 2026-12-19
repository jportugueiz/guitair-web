// Ajuste posterior al previo, contra bypass a -25 dBFS RMS en la DI de
// cada edición con sus controles al centro. El monitor de la cadena aplica
// +6.02 dB tras los efectos y protege los picos en la salida final.
const trimDb={
 acoustic:{0:0.0587, 8:-2.9463, 9:-1.6620, 10:-2.9803, 14:-2.4845, 19:-0.1675, 20:-1.9026, 21:-1.7645, 29:3.1182},
 bass:{0:0.0434, 11:-9.2869, 12:-2.4223, 13:-2.9800, 15:-1.2007, 22:-2.1750, 23:-3.4798, 24:-11.5152, 25:-6.3683, 28:8.6577},
 electric:{0:0.0224, 1:-17.6850, 2:-17.4610, 3:-12.9953, 4:0.5468, 5:-2.2647, 6:-4.6480, 7:1.6690, 16:-3.7517, 17:-8.5894, 18:-11.4422, 26:-3.6155, 27:-9.1492},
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
