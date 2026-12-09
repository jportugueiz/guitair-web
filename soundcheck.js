// Measurement and proposals run on the control thread. The Benzai-derived C++ EQ remains the audio processor.
export const BAND_HZ=[63,125,250,500,1000,2000,4000,8000];
export const db = amplitude => Math.max(-120,20*Math.log10(Math.max(1e-6,amplitude)));
export class Measurement {
  constructor(){this.count=0;this.square=0;this.peak=0;this.clipped=0;this.bands=Array(8).fill(0);}
  add(frame){
    if(!frame || !Array.isArray(frame.bands)||frame.bands.length!==8 || ![frame.rms,frame.peak,frame.clipped,...frame.bands].every(x=>Number.isFinite(x)&&x>=0) || frame.clipped>1)throw new Error('Medición inválida.');
    this.count++;this.square+=frame.rms**2;this.peak=Math.max(this.peak,frame.peak);this.clipped+=frame.clipped;frame.bands.forEach((p,i)=>this.bands[i]+=p);
  }
  summary(){if(this.count<20)throw new Error('Faltan muestras; repite la medición.');return {snapshots:this.count,rmsDb:db(Math.sqrt(this.square/this.count)),peakDb:db(this.peak),clippedFraction:this.clipped/this.count,bands:this.bands.map(x=>x/this.count)};}
}
export function proposeSoundcheck(noise,playing,params,revision){
  for(const part of [noise,playing])if(!part||!Array.isArray(part.bands)||part.bands.length!==8||!Number.isSafeInteger(part.snapshots)||part.snapshots<20||!Number.isFinite(part.clippedFraction)||part.clippedFraction<0||part.clippedFraction>1||!part.bands.every(x=>Number.isFinite(x)&&x>=0))throw new Error('Medición incompleta o inválida.');
  const warnings=[],changes={};const snrDb=playing.rmsDb-noise.rmsDb;
  if(!Number.isSafeInteger(revision)||revision<0||![noise.rmsDb,playing.rmsDb,playing.peakDb,snrDb,...noise.bands,...playing.bands].every(Number.isFinite))throw new Error('Informe inválido.');
  if(noise.bands.length!==8||playing.bands.length!==8)throw new Error('Espectro inválido.');
  const usable=playing.rmsDb>-50&&snrDb>=12&&playing.clippedFraction===0&&noise.clippedFraction===0;
  if(playing.clippedFraction>0)warnings.push('Se detectaron muestras cerca del máximo digital. Baja la ganancia física de la interfaz y repite; un EQ no recupera una entrada saturada.');
  if(noise.clippedFraction>0)warnings.push('El reposo contiene picos cerca del máximo digital. Revisa la entrada y repite.');
  if(playing.rmsDb<=-50)warnings.push('La señal tocada es demasiado baja para proponer EQ con confianza.');
  if(snrDb<12)warnings.push('Hay poca separación entre reposo e interpretación. Repite sin tocar durante la primera fase y revisa el ruido.');
  const energy=playing.bands.map((p,i)=>Math.max(0,p-noise.bands[i]));
  const middle=(energy[3]+energy[4]+energy[5])/3;
  const lowRatioDb=10*Math.log10(Math.max(1e-12,(energy[0]+energy[1])/2)/Math.max(1e-12,middle));
  if(usable&&lowRatioDb>12){
    if(params.eq_enabled&&!params.bypass){changes.low_db=Math.max(-12,Math.round((params.low_db-2)*10)/10);if(changes.low_db===params.low_db)delete changes.low_db;}
    else warnings.push('El EQ está desactivado o hay bypass. Actívalo y repite antes de proponer una corrección.');
  }
  if(!Object.keys(changes).length&&usable)warnings.push('No se propone modificar el EQ: esta medición no justifica un recorte conservador de graves.');
  warnings.push('Lectura eléctrica de la entrada, sin calibración SPL. Un pico espectral puede ser una nota: esta prueba no identifica feedback ni mide la sala.');
  return {schema_version:1,kind:'guitair-soundcheck',created_at:new Date().toISOString(),revision,noise,playing,snrDb,lowRatioDb,usable,changes,warnings,standalone:true,analysis_engine:'BAP FFT / GuitAIr local'};
}
export class SoundcheckSession {
  constructor(store){this.store=store;this.pending=null;this.comparison=null;}
  prepare(noise,playing){this.comparison=null;this.pending=proposeSoundcheck(noise,playing,this.store.params,this.store.revision);return structuredClone(this.pending);}
  apply(){const p=this.pending;if(!p||!p.usable||!Object.keys(p.changes).length)throw new Error('No hay ajustes pendientes.');const before=this.store.params;this.store.apply(p.changes,'Prueba de sonido aprobada',false,p.revision);this.pending=null;this.comparison={before,after:this.store.params,revision:this.store.revision,side:'B'};}
  compare(){const c=this.comparison;if(!c)throw new Error('Aplica primero una propuesta.');if(this.store.revision!==c.revision)throw new Error('El sonido cambió; la comparación anterior ya no está disponible.');const target=c.side==='B'?c.before:c.after;this.store.apply(target,'Comparación de prueba de sonido',false,c.revision);c.side=c.side==='B'?'A':'B';c.revision=this.store.revision;return c.side;}
  discard(){this.pending=null;this.comparison=null;}
}
