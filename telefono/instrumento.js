// Cuerdas pulsadas para la entrada de la pedalera. Sin micrófono ni salida
// paralela: la señal mono pasa por el mismo DSP que la guitarra conectada.
const GUITAR = [40, 45, 50, 55, 59, 64]; // Mi2 a Mi4, de grave a aguda
const MODELS = {
  electric: {
    notes: GUITAR, pluck: .14, pickup: .17, rolloff: .99, brightness: 5200,
    sustain: 7, damping: 1.55, level: .049, attack: .0016,
    filters: [['highpass', 52, .65], ['peaking', 2850, 1.3, 3], ['lowpass', 4600, .68]]
  },
  acoustic: {
    notes: GUITAR, pluck: .17, pickup: 0, rolloff: .93, brightness: 8600,
    sustain: 4.8, damping: 1.25, level: .059, attack: .0014,
    filters: [['highpass', 74, .66], ['peaking', 101, 4, 3.5], ['peaking', 198, 3.5, 3],
      ['peaking', 383, 2, 1.8], ['peaking', 2900, 1.1, 2.5]]
  },
  nylon: {
    notes: GUITAR, pluck: .215, pickup: 0, rolloff: 1.14, brightness: 3900,
    sustain: 4.2, damping: 3.3, level: .059, attack: .0032,
    filters: [['highpass', 65, .65], ['peaking', 93, 4, 3], ['peaking', 182, 3, 3.4],
      ['peaking', 375, 2, 1.6], ['lowpass', 4900, .64]]
  },
  bass: {
    notes: [28, 33, 38, 43], pluck: .21, pickup: .24, rolloff: 1.19, brightness: 3100,
    sustain: 7.8, damping: 2.75, level: .124, attack: .0035,
    filters: [['highpass', 31, .72], ['peaking', 850, 1.4, 2], ['lowpass', 3400, .66]]
  }
};

// La cuerda Si se añade con el identificador 4. Los clientes anteriores
// siguen tocando Mi–La–Re–Sol en 0…3 incluso cuando el PC elige Vector V.
const vectorV = {...MODELS.bass, notes:[...MODELS.bass.notes, 23]};

// Un periodo inicial de la cuerda y un lazo Karplus–Strong amortiguado.
// La tasa de síntesis fija limita el trabajo por rasgueo incluso a 96 kHz.
const RATE = 32000;
const TAU = 2 * Math.PI;
function pluckBuffer(ctx, model, string, fret, velocity) {
  const frequency = 440 * 2 ** ((model.notes[string] + fret - 69) / 12);
  const omega = TAU * frequency / RATE;
  const duration = model.sustain / (1 + frequency / 1000);
  const buffer = ctx.createBuffer(1, Math.ceil(RATE * duration), RATE);
  const data = buffer.getChannelData(0);

  // La pérdida de agudos por vuelta depende del periodo. Compensar el
  // desfase del filtro y el resto fraccionario conserva la afinación.
  const ref = TAU * Math.max(1000, 3 * frequency) / RATE;
  const d = .5 * (Math.sqrt(1 + 8 * model.damping / (frequency * ref * ref)) - 1);
  const pole = d / (1 + d);
  const delay = RATE / frequency - Math.atan2(pole * Math.sin(omega), 1 - pole * Math.cos(omega)) / omega;
  const whole = Math.floor(delay);
  const frac = delay - whole;
  const a = (1 - frac) / (1 + frac);
  const loss = Math.min(.99999, 10 ** (-3 / (duration * frequency)) *
    Math.sqrt(1 + 4 * d * (1 + d) * Math.sin(omega / 2) ** 2));

  // Posición de la púa y lectura magnética. En las dos acústicas se
  // recoge la fuerza en el puente antes de resonar en la caja.
  const point = model.pluck + .025 * (Math.random() - .5);
  const pickup = model.pickup * 2 ** (fret / 12);
  const cutoff = model.brightness * (.33 + .76 * velocity);
  const partials = Math.floor(Math.min(12000, 1.9 * cutoff) / frequency);
  for (let n = 1; n <= partials; n++) {
    const ratio = n * frequency / cutoff;
    let amp = Math.sin(Math.PI * n * point) * Math.exp(-ratio * ratio) / n ** model.rolloff;
    if (pickup) amp *= Math.sin(Math.PI * n * pickup);
    const phase = (Math.random() - .5) * Math.min(2, n * .085);
    const step = omega * n;
    const c = 2 * Math.cos(step);
    let prev = amp * Math.cos(phase - step), sample = amp * Math.cos(phase);
    for (let j = 0; j < whole; j++) {
      data[j] += sample;
      const next = c * sample - prev;
      prev = sample;
      sample = next;
    }
  }
  let energy = 0;
  for (let j = 0; j < whole; j++) energy += data[j] ** 2;
  const scale = model.level * velocity / Math.sqrt(Math.max(energy / whole, 1e-10));
  for (let j = 0; j < whole; j++) data[j] *= scale;
  let low = data[whole - 1], last = low;
  for (let j = whole; j < data.length; j++) {
    const filtered = pole * low + (1 - pole) * data[j - whole];
    last = low + a * (filtered - last);
    low = filtered;
    data[j] = last * loss;
  }
  // Contacto breve de la púa/dedo y bordes sin saltos.
  const attack = RATE * model.attack, contact = Math.floor(.012 * RATE);
  const noise = model.level * velocity * velocity * model.brightness / 24000;
  for (let j = 0; j < contact; j++) {
    data[j] += noise * (Math.random() - .5) * (1 - j / contact) ** 3;
    data[j] *= Math.min(1, j / attack);
    data[data.length - 1 - j] *= j / contact;
  }
  return buffer;
}

export function createInstrument(ctx, destination) {
  const voices = new Map();
  const active = new Set();
  // Margen para acordes. Respuesta lineal hasta ±0,65 y sin retardo
  // de anticipación, para conservar el ataque al entrar en la pedalera.
  const guard = ctx.createWaveShaper();
  guard.curve = Float32Array.from({length: 2049}, (_, i) => {
    const x = (i - 1024) / 1024;
    return Math.abs(x) <= .65 ? x : Math.sign(x) * (.65 + .29 * Math.tanh((Math.abs(x) - .65) / .29));
  });
  guard.connect(destination);
  let model = MODELS.electric, disposed = false;

  function mute(string) {
    const voice = voices.get(string);
    if (!voice) return;
    voices.delete(string);
    const now = ctx.currentTime;
    voice.gain.gain.setValueAtTime(1, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + .012);
    voice.source.stop(now + .014);
  }
  function stop() {
    for (const string of voices.keys()) mute(string);
  }
  // One fresh attack per string, never replayed. Keep only the most recent
  // fingering and velocity. A cache miss always uses the original synthesizer.
  const nextNotes = new Map();
  function clearNotes() {
    for (const n of nextNotes.values()) if (n.id != null) cancelIdleCallback(n.id);
    nextNotes.clear();
  }
  function nextPluck(string, fret, strength) {
    if (typeof requestIdleCallback !== 'function' || typeof cancelIdleCallback !== 'function')
      return pluckBuffer(ctx, model, string, fret, strength);
    const prev = nextNotes.get(string);
    if (prev?.id != null) cancelIdleCallback(prev.id);
    const ready = prev?.fret === fret && prev.strength === strength && prev.buffer;
    const entry = {fret, strength};
    nextNotes.set(string, entry);
    entry.id = requestIdleCallback(deadline => {
      entry.id = null;
      if (disposed || ctx.state !== 'running' || nextNotes.get(string) !== entry ||
          deadline.timeRemaining() < 5) return;
      entry.buffer = pluckBuffer(ctx, model, string, fret, strength);
    });
    return ready || pluckBuffer(ctx, model, string, fret, strength);
  }
  function play(string, fret, velocity = .8) {
    if (disposed || !Number.isInteger(string) || string < 0 || string >= model.notes.length ||
        !Number.isInteger(fret) || fret < 0 || fret > 24 || !Number.isFinite(velocity)) return;
    if (velocity <= 0) return mute(string);
    const strength = Math.min(1, velocity);
    const source = ctx.createBufferSource();
    source.buffer = nextPluck(string, fret, strength);
    const gain = ctx.createGain();
    let end = source;
    for (const [type, frequency, q, db = 0] of model.filters) {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      filter.gain.value = db;
      end.connect(filter);
      end = filter;
    }
    end.connect(gain);
    gain.connect(guard);
    mute(string);
    const voice = {source, gain};
    active.add(voice);
    voices.set(string, voice);
    source.onended = () => {
      if (voices.get(string) === voice) voices.delete(string);
      active.delete(voice);
      source.disconnect();
      gain.disconnect();
      if (disposed && !active.size) guard.disconnect();
    };
    const now = ctx.currentTime;
    source.detune.setValueAtTime(5 * strength ** 2, now);
    source.detune.setTargetAtTime(0, now, .046);
    source.start(now);
  }
  function setType(type, modelId) {
    if (disposed || !Object.prototype.hasOwnProperty.call(MODELS, type)) return;
    const next = type === 'bass' && modelId === 38 ? vectorV : MODELS[type];
    if (model === next) return;
    stop();
    clearNotes();
    model = next;
  }
  function dispose() {
    disposed = true;
    clearNotes();
    stop();
    if (!active.size) guard.disconnect();
  }
  return {play, mute, stop, setType, dispose};
}
