import {connectPhone} from './conexion.js?v=312';
import {createInstrument} from './instrumento.js?v=vector321';

const get = id => document.getElementById(id);
const guitar = get('guitar'), select = get('instrument'), neck = get('neck'), pick = get('pick');
const portrait = matchMedia('(orientation: portrait)');
const types = ['electric','acoustic','nylon','bass'];
const familyOptions = [...select.options];
const gallery = new Map();
let selected = null;
const initial = new URLSearchParams(location.search).get('tipo');
let type = types.includes(initial) ? initial : 'electric';
let state = 'connecting', ctx, synth;
const statusLabels = {connecting:'Conectando',connected:'En PC',local:'En móvil',error:'Sin enlace'};
const link = connectPhone((next,message) => {
  state = next;
  get('link').dataset.state = next;
  get('link').querySelector('span').textContent = statusLabels[next] || 'Sin enlace';
  get('message').textContent = message || (next === 'connected'
    ? 'El sonido sale por la pedalera del computador.'
    : 'El sonido sale por el móvil. Para usar la pedalera, escanea su código QR.');
  if (next === 'connected') {
    synth?.stop();
    // The connection may report its initial state before connectPhone returns.
    queueMicrotask(() => { if (state === 'connected') link.send({kind:'type',type,query:true}); });
  } else if (next === 'error' || next === 'local') {
    const wasFive = selected && gallery.get(selected)?.strings === 5;
    gallery.clear();
    selected=null;
    select.replaceChildren(...familyOptions);
    select.value=type;
    synth?.setType(type);
    if (wasFive) changeLayout(type);
  }
}, receiveSelection);

// The PC supplies display names and IDs only. The DSP profile stays on the PC.
function receiveSelection(data) {
  if (state !== 'connected' || !types.includes(data.type) ||
      !Array.isArray(data.choices) || data.choices.length > 32) return;
  const group=document.createElement('optgroup');
  group.label='Modelos de la pedalera';
  gallery.clear();
  for(const choice of data.choices){
    if(!choice || !Number.isInteger(choice.id) || choice.id<1 || choice.id>99 ||
       !types.includes(choice.type) || typeof choice.name!=='string' || choice.name.length>90)continue;
    const key='model-'+choice.id;
    if(gallery.has(key))continue;
    gallery.set(key,choice);
    group.append(new Option(choice.name+(fiveString(choice)?' · 5 cuerdas':''),key));
  }
  select.replaceChildren(...familyOptions);
  if(group.children.length)select.append(group);
  const key='model-'+data.id;
  selected=gallery.has(key)?key:data.type;
  if(data.id===0){
    selected='pc';
    const current=new Option('Señal original del PC',selected);
    current.disabled=true;
    select.append(current);
  }
  // Do not echo a remote change, silence notes a second time or lose a chord.
  changeLayout(data.type);
  select.value=selected;
}

function prepareAudio() {
  if (state === 'connected') return;
  if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    ctx = new Audio({latencyHint:'interactive'});
    synth = createInstrument(ctx,ctx.destination);
    synth.setType(type);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {
    get('message').textContent = 'Toca otra vez una cuerda para iniciar el audio del móvil.';
  });
}
function emit(event) {
  if (link.send(event)) return;
  if (event.kind === 'play') {
    prepareAudio();
    synth?.play(event.string,event.fret,event.velocity);
  } else if (event.kind === 'type') synth?.setType(event.type);
  else if (event.kind === 'mute') synth?.mute(event.string);
  else synth?.stop();
}

// Each shape starts on the lowest string. -1 silences a string during a sweep.
const chords = {
  'Al aire':[0,0,0,0,0,0], C:[-1,3,2,0,1,0], D:[-1,-1,0,2,3,2], E:[0,2,2,1,0,0],
  F:[1,3,3,2,1,1], G:[3,2,0,0,0,3], A:[-1,0,2,2,2,0], Am:[-1,0,2,2,1,0],
  Dm:[-1,-1,0,2,3,1], Em:[0,2,2,0,0,0]
};
const bassChords = {
  'Al aire':[0,0,0,0], C:[-1,3,2,0], D:[-1,5,4,2], E:[0,2,2,1],
  F:[1,3,3,2], G:[3,2,0,0], A:[-1,0,2,2], Am:[-1,0,2,5],
  Dm:[-1,5,3,2], Em:[0,2,2,0]
};
const notes = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const open = [4,9,2,7,11,4];
// Si grave se dibuja antes del Mi. El enlace reserva 0…3 a las cuatro
// cuerdas habituales y anuncia la quinta solo al conectarse a un PC compatible.
function fiveString(model) {
  return model?.type === 'bass' && model.id === 38 && model.strings === 5;
}
const wireString = i => count === 5 ? (i === 0 ? 4 : i-1) : i;
function stringCount(kind) {
  return kind === 'bass' ? (fiveString(gallery.get(selected)) ? 5 : 4) : 6;
}
function changeLayout(next) {
  if (type === next && count === stringCount(next)) return;
  const keepChord = type === next;
  sweep++;
  hands.clear();
  type = next;
  drawStrings(keepChord);
}
const hands = new Map();
let first = 1, count = 6, lefty = false, chord = 'Al aire', sweep = 0;
const slot = i => (i + .5) / count * 100 + '%';
const clamp = (x,max) => Math.max(0,Math.min(max,x));
function fretted(string) {
  let fret = 0;
  for (const hand of hands.values()) {
    if (hand.onNeck && hand.string === string) fret = Math.max(fret, hand.fret);
  }
  return fret;
}
function pitch(i) {
  const held = fretted(i);
  if (held) return held;
  if (count === 5 && i === 0) return chord === 'Al aire' ? 0 : -1;
  return (type === 'bass' ? bassChords : chords)[chord][wireString(i)];
}

function mark() {
  const dots = [];
  for (let i=0;i<count;i++) {
    const fret = pitch(i);
    const note = fret < 0 ? '×' : notes[(open[wireString(i)]+fret)%12];
    get('pick-strings').children[i].dataset.note = note;
    if (fret < first || fret >= first+5) continue;
    const dot = document.createElement('span');
    dot.className = 'finger' + (fretted(i) ? ' held' : '');
    dot.style.setProperty('--slot',slot(i));
    dot.style.setProperty('--fret',(fret-first+.5)*20+'%');
    dot.textContent = note;
    dots.push(dot);
  }
  get('markers').replaceChildren(...dots);
}

function drawFrets() {
  get('range').textContent = first+' – '+(first+4);
  get('prev').disabled = first === 1;
  get('next').disabled = first === 16;
  get('frets').replaceChildren();
  for (let fret=first;fret<first+5;fret++) {
    const cell = document.createElement('div');
    cell.className = 'fret';
    if ([3,5,7,9,12,15,17,19].includes(fret)) cell.dataset.inlay = '';
    const label = document.createElement('b');
    label.textContent = fret;
    cell.append(label);
    get('frets').append(cell);
  }
  mark();
}

function choose(name) {
  chord = name;
  if (name !== 'Al aire') first = 1;
  for (const b of get('chords').children) b.setAttribute('aria-pressed',String(b.textContent === name));
  drawFrets();
}
function drawStrings(keepChord=false) {
  guitar.dataset.type=type;
  select.value=selected||type;
  count = stringCount(type);
  const gauges = count === 5 ? [8,7,6,5,4] : count === 4 ? [7,6,5,4] : [5,4.5,4,3,2.5,2];
  for (const container of [get('neck-strings'),get('pick-strings')]) {
    container.replaceChildren();
    for (let i=0;i<count;i++) {
      const string = document.createElement('div');
      string.className = 'string' + (i<3 || type==='bass' ? ' wound' : '');
      string.style.setProperty('--weight',gauges[i]+'px');
      string.style.setProperty('--slot',slot(i));
      string.addEventListener('animationend',() => string.classList.remove('pulse'));
      container.append(string);
    }
  }
  if (keepChord) drawFrets();
  else { first = 1; choose('Al aire'); }
}
function pluck(string,velocity=.83) {
  const fret = pitch(string);
  if (fret < 0) {emit({kind:'mute',string:wireString(string)});return;}
  emit({kind:'play',string:wireString(string),fret,velocity});
  for (const id of ['neck-strings','pick-strings']) {
    const line = get(id).children[string];
    line.classList.add('pulse');
    for (const animation of line.getAnimations?.() || []) animation.currentTime = 0;
  }
}
function silence() {
  sweep++;
  hands.clear();
  emit({kind:'stop'});
  mark();
}
function release(event) {
  const hand = hands.get(event.pointerId);
  if (!hand) return;
  hands.delete(event.pointerId);
  if (hand.onNeck) mark();
}

function position(event) {
  const hand = hands.get(event.pointerId);
  if (!hand) return;
  const rect = (hand.onNeck ? neck : pick).getBoundingClientRect();
  const x = (event.clientX-rect.left)/rect.width;
  const y = (event.clientY-rect.top)/rect.height;
  const across = portrait.matches ? (lefty ? 1-x : x) : y;
  const along = portrait.matches ? y : (lefty ? 1-x : x);
  const prev = hand.string;
  const string = clamp(Math.floor(across*count),count-1);
  if (hand.onNeck) {
    const fret = first + clamp(Math.floor(along*5),4);
    if (prev === string && hand.fret === fret) return;
    hand.string = string;
    hand.fret = fret;
    mark();
    pluck(string,.74);
  } else if (prev !== string) {
    hand.string = string;
    const elapsed = Math.max(1,event.timeStamp - hand.time);
    hand.time = event.timeStamp;
    if (prev === undefined) {pluck(string);return;}
    // A fast finger can jump over several strings between consecutive samples.
    const step = Math.sign(string-prev);
    const velocity = .63 + .3*clamp(35*Math.abs(string-prev)/elapsed,1);
    for (let i=prev+step;i!==string+step;i+=step) pluck(i,velocity);
  }
}
for (const zone of [neck,pick]) {
  zone.addEventListener('pointerdown',event => {
    if (event.button !== 0) return;
    event.preventDefault();
    prepareAudio();
    zone.setPointerCapture(event.pointerId);
    hands.set(event.pointerId,{onNeck:zone===neck,time:event.timeStamp});
    position(event);
  });
  zone.addEventListener('pointermove',position);
  zone.addEventListener('pointerup',event => {position(event);release(event);});
  zone.addEventListener('pointercancel',release);
  zone.addEventListener('lostpointercapture',release);
  zone.addEventListener('contextmenu',event=>event.preventDefault());
}
for (const name of Object.keys(chords)) {
  const button = document.createElement('button');
  button.textContent = name;
  button.addEventListener('click',() => {silence();choose(name);});
  get('chords').append(button);
}
for (const [id,offset] of [['prev',-5],['next',5]]) {
  get(id).addEventListener('click',() => {silence();first = clamp(first+offset,16);choose('Al aire');});
}
get('lefty').addEventListener('click',() => {
  silence();
  lefty = !lefty;
  get('lefty').setAttribute('aria-pressed',String(lefty));
  guitar.classList.toggle('lefty',lefty);
});
select.addEventListener('change',() => {
  const model=gallery.get(select.value);
  if(!model&&!types.includes(select.value))return;
  silence();
  const next=model?.type||select.value;
  selected=select.value;
  changeLayout(next);
  if(model)link.send({kind:'model',id:model.id});
  else emit({kind:'type',type,chosen:true});
});
get('mute').addEventListener('click',silence);
for (const id of ['help','link']) get(id).addEventListener('click',() => {
  silence();
  get('manual').showModal();
});
document.addEventListener('keydown',event => {
  if (event.altKey || event.ctrlKey || event.metaKey || get('manual').open || event.target === select) return;
  if (event.key === ' ' && event.target.tagName === 'BUTTON') return;
  if (event.key === ' ') silence();
  else if (/^[1-6]$/.test(event.key) && Number(event.key)<=count) pluck(Number(event.key)-1);
  else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    prepareAudio();
    const token = ++sweep;
    for (let i=0;i<count;i++) setTimeout(() => {
      if (sweep === token) pluck(event.key === 'ArrowDown' ? i : count-1-i);
    },i*16);
  } else return;
  event.preventDefault();
});
window.addEventListener('pagehide',silence);
document.addEventListener('visibilitychange',() => {if (document.hidden) silence();});
window.addEventListener('orientationchange',silence);
drawStrings();
