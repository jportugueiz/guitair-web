// Perillas de hardware sobre rangos nativos: se giran arrastrando arriba/abajo.
import { knobLayers } from './studio-skin.js?v=web-studio-5';
// The StateStore remains authoritative: one `change` transaction per gesture.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function formatHardwareValue(key, value, spec = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (key==='delay_beats') return number.toLocaleString('es',{maximumFractionDigits:4})+(number===1?' negra':' negras');
  if (key.endsWith('_mix')) return `${Math.round(number * 100)} %`;
  const maximumFractionDigits = Number(spec.step) >= 1 ? 0 : Number(spec.step) >= .1 ? 1 : 2;
  const text = number.toLocaleString('es', {maximumFractionDigits});
  return spec.unit ? `${text} ${spec.unit}` : text;
}

// The same stored 0..15 knob has a different meaning in each DSP algorithm.
export function modulationDepth(mode, value, mix) {
  const d=Number(value);
  const fmt=n=>n.toLocaleString('es',{maximumFractionDigits:3,useGrouping:false});
  const name=['Chorus','Flanger','Phaser','Trémolo'][mode]||'Chorus';
  const label='Profundidad · '+name;
  const unit=mode===0?'ms':'/15';
  const scale=fmt(d)+(mode===0?' ms':' de 15');
  const width=900*(d<=5?d/5:1+(d-5)*.025);
  const detail=mode===1?'Retardo de 1,5 ± '+fmt(1.4*d/15)+' ms':
               mode===2?'Barrido de '+fmt(1200-width)+' a '+fmt(1200+width)+' Hz':
               mode===3?(Number.isFinite(mix)?'Atenuación máxima con esta mezcla '+fmt(100*d*mix/15)+' %':'Atenuación de la señal procesada '+fmt(100*d/15)+' %'):
               'Retardo de 18 ± '+fmt(d)+' ms';
  return {label,unit,detail,text:scale+' · '+detail};
}

function depthReadout(range,row,quick) {
  const doc=range.ownerDocument;
  const mode=Number(doc.getElementById('param-mod_type')?.value||0);
  const info=modulationDepth(mode,range.value,doc.getElementById('param-mod_mix')?.valueAsNumber);
  range.setAttribute('aria-label',info.label);
  range.title=info.label+' · '+info.text+' · Arrastra en vertical o usa las flechas';
  if(row) {
    row.querySelector('.parameter-label').textContent=info.label;
    row.querySelector('.parameter-value small').textContent=info.unit;
    const number=row.querySelector('input[type=number]');
    number.setAttribute('aria-label',info.label+(mode===0?', en milisegundos':', de 0 a 15'));
    let note=row.querySelector('.mod-depth-detail');
    if(!note){
      note=doc.createElement('span');
      note.className='mod-depth-detail';
      note.id='mod-depth-detail';
      note.style.cssText='display:block;grid-column:1/-1;color:#a8e7ec;font-size:12px;line-height:1.35;margin-top:5px';
      row.append(note);
      number.setAttribute('aria-describedby',note.id);
    }
    note.textContent=info.detail;
  }
  if(quick){
    const label=quick.querySelector('label');
    if(label)label.textContent=mode===0?'DEPTH · ms':'DEPTH · /15';
    quick.title=range.title;
  }
  return info.text;
}

function quantize(range, value) {
  const minimum = Number(range.min), maximum = Number(range.max);
  const step = Number(range.step) || .01;
  return Number(clamp(minimum + Math.round((value - minimum) / step) * step, minimum, maximum).toFixed(10));
}

function ensureKnobStyle(document) {
  if (document.getElementById('hw-knob-style')) return;
  const style = document.createElement('style'); style.id = 'hw-knob-style';
  style.textContent = `.point-fader--knob{background:radial-gradient(ellipse at 50% 40%,#ffffff0d,#0000 70%)!important;border-color:transparent!important;box-shadow:none!important}
.point-fader--knob>.point-fader-ruler,.point-fader--knob>.point-fader-track,.point-fader--knob>.point-fader-target{display:none!important}
.hw-rot{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;--hw-angle:0deg;--hw-fill:0deg}
.hw-rot img{position:absolute;inset:0;width:100%;height:100%;user-select:none}
.hw-rot .hw-cap{transform:rotate(var(--hw-angle));transition:transform 40ms linear}
.hw-arc{position:absolute;inset:-5px;border-radius:50%;background:conic-gradient(from 225deg,var(--hw-accent) var(--hw-fill),#ffffff14 var(--hw-fill) 270deg,transparent 270deg);mask:radial-gradient(closest-side,transparent 86%,#000 88% 97%,transparent 99%);-webkit-mask:radial-gradient(closest-side,transparent 86%,#000 88% 97%,transparent 99%);filter:drop-shadow(0 0 3px var(--hw-accent))}
.point-fader--knob.is-sliding .hw-arc{filter:drop-shadow(0 0 6px var(--hw-accent))}
.point-fader--knob.is-disabled .hw-rot{filter:grayscale(1)}
.point-fader--knob:focus-within{outline:none!important}.point-fader--knob:focus-within .hw-arc{filter:drop-shadow(0 0 6px var(--hw-accent)) brightness(1.25)}`;
  document.head.append(style);
}

function attachPointFader(range, spec) {
  const document = range.ownerDocument, quick = range.closest('.quick-parameter');
  const dial = document.createElement('div');
  dial.className = `point-fader${quick ? ' point-fader--compact' : ''}`;
  dial.innerHTML = '<span class="point-fader-ruler" aria-hidden="true"></span><span class="point-fader-track" aria-hidden="true"><span class="point-fader-fill"></span></span><span class="point-fader-target" aria-hidden="true"><span class="point-fader-glow"></span><span class="point-fader-core"></span></span>';

  dial.classList.add('point-fader--knob');
  const accent = (getComputedStyle(document.body).getPropertyValue('--accent') || '').trim() || '#3fd0ff';
  const size = quick ? 58 : 66, layers = knobLayers(size, accent, 'black');
  const rot = document.createElement('span'); rot.className = 'hw-rot'; rot.setAttribute('aria-hidden', 'true');
  rot.style.width = rot.style.height = size + 'px';
  rot.innerHTML = `<i class="hw-arc"></i><img src="${layers.base}" alt=""><img class="hw-cap" src="${layers.cap}" alt=""><img src="${layers.gloss}" alt="">`;
  rot.style.setProperty('--hw-accent', accent);
  dial.append(rot); ensureKnobStyle(document);
  range.parentNode.insertBefore(dial, range);
  dial.append(range);
  range.classList.add('point-fader-input');
  range.setAttribute('aria-orientation', 'vertical');
  range.setAttribute('title', 'Gira la perilla arrastrando arriba o abajo · Mouse o dedo · Shift: precisión · Doble clic: valor inicial');
  const row = range.closest('.parameter-row');
  row?.classList.add('has-point-fader');
  let gesture = null;
  const key = range.dataset.hardwareKey || range.id.replace(/^param-/, '');
  const gain = () => key==='amp_gain' ? window.guitairDesktop?.ampControls?.gain() : null;
  if(key==='amp_gain')range.step='any';
  function refresh() {
    const taper=gain();
    const amount = taper ? taper.read(Number(range.value))/100 : clamp((Number(range.value) - Number(range.min)) / (Number(range.max) - Number(range.min) || 1), 0, 1);
    dial.style.setProperty('--point-position', `${(1-amount)*100}%`);
    dial.style.setProperty('--point-ratio', String(1-amount));
    dial.style.setProperty('--point-fill', `${amount*100}%`);
    rot.style.setProperty('--hw-angle', `${-135 + 270 * amount}deg`);
    rot.style.setProperty('--hw-fill', `${270 * amount}deg`);
    dial.classList.toggle('is-disabled', range.disabled);
    dial.classList.toggle('is-zero', Number(range.value) === 0);
    const text = key==='mod_depth_ms' ? depthReadout(range,row,quick) : taper ? formatHardwareValue(key,amount*100,taper.spec) : formatHardwareValue(key, range.value, spec);
    range.setAttribute('aria-valuetext', text);
    const readout = quick?.querySelector('output');
    if (readout) readout.textContent = text;
  }
  function preview(value) {
    range.value = String(gain()?value:quantize(range, value));
    range.dispatchEvent(new Event('input', {bubbles: true}));
    refresh();
  }
  function releaseCapture(id) {
    try { if (range.hasPointerCapture?.(id)) range.releasePointerCapture(id); } catch {}
  }
  function cancel(restore = true) {
    if (!gesture) return;
    const current = gesture; gesture = null;
    dial.classList.remove('is-sliding');
    releaseCapture(current.id);
    if (restore !== false) preview(current.initial);
  }
  function pointerDown(event) {
    if (range.disabled || (event.button !== undefined && event.button !== 0)) return;
    event.preventDefault();
    range.focus({preventScroll: true});
    gesture = {id: event.pointerId, x: event.clientX, y: event.clientY,
      initial: Number(range.value), raw: gain()?.read(Number(range.value)) ?? Number(range.value)};
    try { range.setPointerCapture(event.pointerId); } catch {}
    dial.classList.add('is-sliding');
  }
  function pointerMove(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (range.disabled) { cancel(); return; }
    event.preventDefault();
    const delta = gesture.y - event.clientY;
    const taper=gain();
    if(taper){
      gesture.x=event.clientX;gesture.y=event.clientY;
      gesture.raw=clamp(gesture.raw+100*delta/(event.shiftKey?1440:240),0,100);
      preview(taper.encode(gesture.raw));return;
    }
    const travel = 160;
    const sensitivity = (Number(range.max) - Number(range.min)) / travel * (event.shiftKey ? .1 : 1);
    gesture.x = event.clientX; gesture.y = event.clientY;
    gesture.raw = clamp(gesture.raw + delta * sensitivity, Number(range.min), Number(range.max));
    preview(gesture.raw);
  }
  function pointerUp(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (range.disabled) { cancel(); return; }
    const current = gesture; gesture = null;
    dial.classList.remove('is-sliding');
    // Release before publishing: a committed preset can replace the card DOM.
    releaseCapture(current.id);
    if (Number(range.value) !== current.initial) range.dispatchEvent(new Event('change', {bubbles: true}));
    refresh();
  }
  function doubleClick(event) {
    if (range.disabled || !Number.isFinite(Number(spec.default))) return;
    event.preventDefault();
    const previous = Number(range.value);
    preview(gain()?.encode(50) ?? Number(spec.default));
    if (Number(range.value) !== previous) range.dispatchEvent(new Event('change', {bubbles: true}));
  }
  function lostCapture(event) { if (gesture?.id === event.pointerId) cancel(); }
  function gainKey(event){
    const taper=gain();
    if(!taper||range.disabled)return;
    const step={ArrowUp:.1,ArrowRight:.1,ArrowLeft:-.1,ArrowDown:-.1,PageUp:1,PageDown:-1};
    if(!Object.hasOwn(step,event.key)&&!['Home','End'].includes(event.key))return;
    event.preventDefault();
    const prev=Number(range.value);
    const next=event.key==='Home'?0:event.key==='End'?100:clamp(taper.read(prev)+step[event.key],0,100);
    preview(taper.encode(next));
    if(Number(range.value)!==prev)range.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const listeners = [['keydown',gainKey],['input', refresh], ['pointerdown', pointerDown], ['pointermove', pointerMove],
    ['pointerup', pointerUp], ['pointercancel', cancel], ['lostpointercapture', lostCapture], ['dblclick', doubleClick]];
  for (const [name, listener] of listeners) range.addEventListener(name, listener);
  refresh();
  return {range, refresh, cancel, destroy() {
    gesture = null;
    for (const [name, listener] of listeners) range.removeEventListener(name, listener);
  }};
}

function attachMeter(element) {
  element.setAttribute('aria-hidden', 'true'); // Existing numerical dBFS readouts remain accessible.
  element.innerHTML = '<div class="hardware-vu-window"><div class="hardware-vu-scale"><span>−60</span><span>−36</span><span>−24</span><span>−12</span><span>0</span></div><div class="hardware-vu-rail"></div><div class="hardware-vu-footer"><span>RMS · dBFS</span><span class="hardware-vu-peak">PEAK</span></div></div>';
  const rail = element.querySelector('.hardware-vu-rail'), segments = [];
  for (let index = 0; index < 40; ++index) {
    const segment = element.ownerDocument.createElement('i');
    const db = -60 + (index + 1) / 40 * 60;
    segment.className = `hardware-vu-segment ${db >= -3 ? 'red' : db >= -12 ? 'amber' : 'green'}`;
    rail.append(segment); segments.push(segment);
  }
  const peak = element.querySelector('.hardware-vu-peak');
  return {element, update(metrics = {}) {
    const side = element.dataset.hardwareVu;
    const amplitude = Math.max(0, Number(metrics[`${side}_rms`]) || 0);
    const peakAmplitude = Math.max(0, Number(metrics[`${side}_peak`]) || 0);
    const db = amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity;
    const count = Math.ceil(clamp((db + 60) / 60, 0, 1) * segments.length);
    segments.forEach((segment, index) => segment.classList.toggle('is-lit', index < count));
    // Native float32 ceiling can round a fraction below mathematical -1 dBFS.
    peak.classList.toggle('is-hot', peakAmplitude >= Math.pow(10, -1 / 20) - 1e-6);
    element.classList.toggle('has-signal', amplitude > 1e-5);
  }};
}

export function createHardwareControls(catalog, options = {}) {
  const root = options.root || document;
  const controls = new Map(), meters = [];
  function prune() {
    for (const [range, control] of controls) if (!range.isConnected) {
      control.destroy(); controls.delete(range);
    }
  }
  function mount(scope = root) {
    prune();
    scope.querySelectorAll('.parameter-row input[type="range"], .quick-parameter input[type="range"]').forEach(range => {
      if (controls.has(range)) return;
      const key = range.dataset.hardwareKey || range.id.replace(/^param-/, '');
      const spec = catalog.specs[key];
      if (spec) controls.set(range, attachPointFader(range, spec));
    });
    scope.querySelectorAll('[data-hardware-vu]').forEach(element => {
      if (!meters.some(meter => meter.element === element)) meters.push(attachMeter(element));
    });
  }
  function sync(params) {
    prune();
    for (const [range, control] of controls) {
      if (params || range.disabled) control.cancel(false);
      const key = range.dataset.hardwareKey;
      if (key && params && Object.hasOwn(params, key)) range.value = params[key];
      control.refresh();
    }
  }
  function updateMeters(metrics) { for (const meter of meters) meter.update(metrics); }
  mount(); sync(); updateMeters({});
  return {mount, sync, updateMeters, destroy() {
    for (const control of controls.values()) control.destroy();
    controls.clear(); meters.length = 0;
  }};
}
