// Paso «calibra con tu guitarra»: el usuario toca 10–20 s en DI y el preset encontrado se adapta a su
// guitarra. JS puro (Worker del navegador y Node).
//  1. Nivel: la ganancia de entrada iguala la sonoridad de su DI con la del DI de la edición (con el que
//     se calculó la ganancia del ampli), con un máximo de +6 dB.
//  2. Ruido: si el piso de ruido de su DI está a menos de 45 dB de la señal, se activa una puerta de
//     ruido suave (atenuación limitada) con el umbral por encima de ese piso.
//  3. Espectro: se renderiza la cadena (sin efectos) con su DI y con el DI de la edición. El preset se
//     ajustó para que el DI de la edición sonara como la guitarra de la referencia: la diferencia entre
//     los dos renders es lo que su guitarra cambia (una single coil barata más chillona, una humbucker más
//     oscura). Se corrige con la EQ de 3 bandas (mínimos cuadrados regularizados, el mismo ajuste del
//     buscador) y, si sobra brillo por encima de 6 kHz, con el filtro paso bajo.
//  4. Comprobación: un último render con su DI mide cuánto se acercó.
import {describe,BANDS,quantile} from './tone-analysis.js?v=tone-5';
import {fitEq,eqCurve,specDistance,bandWeights} from './tone-model.js?v=tone-5';
import {lufs} from './tone-loudness.js?v=tone-5';

export const CAL={maxBoost:6,maxCut:-12,snrGate:45,gateRange:12,gateMargin:22,lambda:.6,eqLimit:6,lps:[12000,10000,9000,8000,7000,6000],hiTol:1.5,minSeconds:6};
const db=v=>10*Math.log10(Math.max(v,1e-20));
// Nivel, piso de ruido y relación señal/ruido de una toma DI (tramas de 50 ms, sin continua).
export function diStats(x0){
 const n=x0.length,x=new Float32Array(n);const c=Math.exp(-2*Math.PI*30/48000);let px=0,py=0;
 for(let i=0;i<n;i++){const v=x0[i];py=c*(py+v-px);px=v;x[i]=py;}
 const W=2400,r=[];for(let at=0;at+W<=n;at+=W){let e=0;for(let i=at;i<at+W;i++)e+=x[i]*x[i];r.push(e/W);}
 if(r.length<20)return null;
 const top=Math.max(...r),act=r.filter(v=>v>top*1e-3),level=db(act.reduce((s,v)=>s+v,0)/act.length);
 const sig=db(quantile(r,.95)),med=db(quantile(act,.5));
 // Piso de ruido: solo en pausas de verdad (tramas ≥20 dB por debajo de la mediana, sin silencio
 // digital). Si el músico no deja pausas (notas que se encadenan), no se puede medir: floor = null.
 const pauses=r.filter(v=>db(v)<med-20&&v>1e-15).sort((p,q)=>p-q);
 let floor=null;if(pauses.length*W/48000>=.4){const h=pauses.slice(0,Math.max(2,Math.ceil(pauses.length/2)));floor=db(h.reduce((s,v)=>s+v,0)/h.length);}
 return {level,floor,sig,snr:floor===null?null:sig-floor,seconds:n/48000,peak:db(x0.reduce((m,v)=>Math.max(m,v*v),0)),pauses:+(pauses.length*W/48000).toFixed(2)};
}
// Energía por encima de 6 kHz respecto a 160 Hz–6 kHz (dB) en un LTAS.
export function highShare(f){
 let a=0,b=0;BANDS.forEach((fc,i)=>{const p=10**((f.ltas[i])/10);if(fc>=6000&&fc<=12700)a+=p;else if(fc>=160&&fc<6000)b+=p;});return db(a/b);
}
const vec=f=>f.ltas.map((v,i)=>.5*v+.5*f.env[1][i]);
const DRY={delay_enabled:false,reverb_enabled:false,mod_enabled:false,gate_enabled:false};
// params: preset propuesto (con efectos). user: DI del usuario (mono 48 kHz). edi: DI de la edición.
// render(params,input) → Float32Array (mono, mezcla L/R) con el motor real.
export async function calibrate({params,user:user0,edi,render,cal=CAL,check=()=>{}}){
 const user=user0.length>20*48000?user0.subarray(0,20*48000):user0,su=diStats(user),se=diStats(edi);
 if(!su||su.seconds<cal.minSeconds)throw Error('Toca al menos '+cal.minSeconds+' s en tu guitarra (mejor 10–20 s), sin efectos y directa a la interfaz.');
 const notes=[];
 // 1. Ganancia de entrada (máximo +6 dB).
 const want=se.level-su.level,inGain=Math.round(Math.max(cal.maxCut,Math.min(cal.maxBoost,want))*2)/2;
 if(want>cal.maxBoost+.5)notes.push(`Tu guitarra llega ${(want).toFixed(1).replace('.',',')} dB más baja que la de referencia del catálogo: subo la entrada solo +${cal.maxBoost} dB (para no subir el ruido). Si puedes, sube la ganancia de tu interfaz.`);
 // 2. Puerta de ruido suave.
 let gate=null;
 if(su.snr===null)notes.push('No hay pausas en tu toma para medir el ruido de fondo (las notas se encadenan): no activo la puerta de ruido. Si oyes zumbido entre frases, toca dejando silencios y vuelve a calibrar.');
 else if(su.snr<cal.snrGate){
  const thr=Math.round(Math.max(-90,Math.min(-20,Math.min(su.floor+inGain+cal.gateMargin,su.level+inGain-18))));
  // atenuación justa para dejar el ruido ≥45 dB por debajo de la señal (más un margen), sin cerrar del todo
  // con un ampli saturado (ganancia ≥7) la etapa de ganancia sube el ruido casi hasta el nivel de las
  // notas: hace falta cerrar del todo entre frases (60 dB, como el ajuste por defecto de la puerta); lo «suave» es la apertura y el cierre
  const hot=(params.amp_gain??0)>=7,range=hot?60:Math.round(Math.max(cal.gateRange,Math.min(40,cal.snrGate-su.snr+6)));
  gate={gate_enabled:true,gate_threshold_db:thr,gate_attack_ms:1,gate_hold_ms:60,gate_release_ms:150,gate_range_db:range};
  notes.push(`Tu DI tiene el ruido de fondo a ${su.snr.toFixed(0)} dB de la señal (menos de ${cal.snrGate} dB): activo una puerta de ruido suave (umbral ${thr} dBFS, atenúa ${range} dB entre notas, abre en 1 ms y cierra en 150 ms).`);
 }
 const base={...params,...DRY,input_gain_db:inGain,amp_level_db:0};
 check();
 // 3. Espectro de los dos renders.
 const [yU,yE]=await Promise.all([render(base,user),render({...params,...DRY,input_gain_db:0,amp_level_db:0},edi)]);check();
 const fU=describe(yU),fE=describe(yE);if(!fU||!fE)throw Error('Tu toma no tiene suficiente señal.');
 const w=bandWeights('electric').map((v,i)=>BANDS[i]<100||BANDS[i]>10000?0:v);
 const vU=vec(fU),vE=vec(fE),resid=vE.map((v,i)=>v-vU[i]);
 const before=specDistance(vE,vU,w);
 const [dl,dm,dh]=fitEq(resid,w,cal.lambda,cal.eqLimit);
 const lim=v=>Math.max(-12,Math.min(12,Math.round(v*2)/2));
 const eq={low_db:lim((params.low_db||0)+dl),mid_db:lim((params.mid_db||0)+dm),high_db:lim((params.high_db||0)+dh)};
 // Paso bajo: el que deja la energía >6 kHz de tu guitarra más cerca de la del preset con el DI de la edición.
 const cur={...params,...eq},hiE=highShare(fE),curveOf=lp=>eqCurve({...cur,hp_hz:params.hp_hz??70,lp_hz:lp,low_hz:params.low_hz??180,mid_hz:params.mid_hz??1200,high_hz:params.high_hz??5000,mid_q:params.mid_q??.8});
 const c0=eqCurve({...params,hp_hz:params.hp_hz??70,lp_hz:params.lp_hz??12000,low_hz:params.low_hz??180,mid_hz:params.mid_hz??1200,high_hz:params.high_hz??5000,mid_q:params.mid_q??.8,low_db:params.low_db||0,mid_db:params.mid_db||0,high_db:params.high_db||0});
 // se baja el corte solo lo necesario: el primero (de más alto a más bajo) que deja el exceso ≤ hiTol dB
 const lps=cal.lps.filter(v=>v<=(params.lp_hz??12000));let lp=lps[0]??(params.lp_hz??12000);
 for(const cand of lps){const c1=curveOf(cand),d=highShare({ltas:fU.ltas.map((v,i)=>v+c1[i]-c0[i])})-hiE;lp=cand;if(d<=cal.hiTol)break;}
 const out={...params,...eq,lp_hz:lp,input_gain_db:inGain,...(gate||{gate_enabled:false})};
 check();
 // 4. Comprobación con un render real.
 const yC=await render({...out,...DRY,gate_enabled:out.gate_enabled,amp_level_db:0},user);check();
 const fC=describe(yC),after=fC?specDistance(vE,vec(fC),w):null;
 const pickup=pickupGuess(describe(user),describe(edi),dh,lp<(params.lp_hz??12000));
 if(pickup)notes.push(pickup);
 return {params:out,notes,stats:{user:su,edition:se},inGain,gate,eqDelta:{low_db:dl,mid_db:dm,high_db:dh},lp,
  distance:{before:+before.toFixed(2),after:after===null?null:+after.toFixed(2)},
  high:{edition:+hiE.toFixed(1),before:+highShare(fU).toFixed(1),after:fC?+highShare(fC).toFixed(1):null},
  loud:{before:lufs(yU),after:lufs(yC)}};
}
// Orientación sobre la pastilla, a partir del brillo del DI (2–5 kHz frente a 200–800 Hz).
function pickupGuess(fu,fe,dh,lpCut){
 if(!fu||!fe)return null;const band=(f,lo,hi)=>{let s=0,n=0;BANDS.forEach((fc,i)=>{if(fc>=lo&&fc<=hi){s+=f.ltas[i];n++;}});return s/n;};
 const b=band(fu,2000,5000)-band(fu,200,800),e=band(fe,2000,5000)-band(fe,200,800),d=b-e;
 const done=dh<0||lpCut?'la EQ'+(lpCut?' y el corte de agudos quitan':' quita')+' brillo para que no suene chillona.':dh>0?'la EQ le devuelve brillo.':'con este preset la saturación ya iguala el brillo y no hace falta cambiar la EQ.';
 const done2=dh>0?'la EQ le devuelve brillo para que no suene apagada.':dh<0||lpCut?'aun así sobraba algo de brillo arriba y se recorta.':'con este preset la saturación ya iguala el brillo y no hace falta cambiar la EQ.';
 if(d>3)return `Tu guitarra es ${d.toFixed(0)} dB más brillante que la del catálogo (típico de una single coil): ${done}`;
 if(d<-3)return `Tu guitarra es ${(-d).toFixed(0)} dB más oscura que la del catálogo (típico de una humbucker): ${done2}`;
 return null;
}
