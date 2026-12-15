// GuitAIr · Modo Vivo · Worker del seguidor. Recibe la DI (por el MessagePort del tap del AudioWorklet en
// la web, o reenviada desde el host nativo en el escritorio), sigue la partitura y decide las escenas.
// Envía al hilo de la página: 'commit' (en cuanto se decide) y 'state' (~15 por segundo) para la pantalla.
import { FeatureExtractor, ScoreFollower, STATES, calibrateFromTake, calibrateWithClick } from './vivo-follower.js?v=vivo-4';
import { Conductor } from './vivo-conductor.js?v=oido322';
import { EnsayoFollower, HybridFollower, ensayoValido, learnRehearsal, compactFrame } from './vivo-ensayo.js?v=vivo-4';

let map = null, fe = null, fol = null, con = null, tapPort = null, rate = 48000, feOpts = {};
let lastPost = 0, workMs = 0, audioSec = 0, rec = null, winMs = 0, winSec = 0, cpuNow = null, ens = null;
const now = () => performance.now();

function setup(d) {
  map = d.map; rate = d.sampleRate;
  feOpts = d.edition === 'bass' ? { fmin: 35, nfft: 4096 } : { fmin: 75 };
  fe = new FeatureExtractor(rate, feOpts);
  // Con ENSAYO guardado: híbrido según la confianza (partitura + ensayo, por compás y armonía).
  // Sin ensayo: seguimiento por compás y armonía de la partitura (INFORME vivo3: 76 % a tiempo con partitura
  // ajena frente a 35 % nota a nota). El seguidor nota a nota queda como opción avanzada (d.follower === 'notas').
  fol = ensayoValido(map) ? new HybridFollower(map, { fps: fe.fps })
    : d.follower === 'notas' ? new ScoreFollower(map, { warnings: !!d.warnings })
    : new EnsayoFollower(map, { fps: fe.fps, noEnsayo: true });
  con = new Conductor(map, fol, { autoAllowed: d.autoAllowed !== false, targets: d.targets, initial: d.initial || d.targets[0], clean: d.clean, manual: d.manual });
  workMs = 0; audioSec = 0; lastPost = 0;
  postState(true);
}

function feed(samples) {
  if (!fol) return;
  if (rec && rec.length < 4000) rec.push(samples.slice());
  // ENSAYO: solo se guardan rasgos compactos (croma + ataques, ~3 KB/s), no el audio: sin límite práctico de duración
  if (ens) { const frs = ens.fe.push(samples); for (const f of frs) ens.frames.push(compactFrame(f)); ens.sec += samples.length / rate;
    if (ens.sec - ens.lastPost >= 0.25) { ens.lastPost = ens.sec; postMessage({ type: 'ensayo-progreso', sec: ens.sec }); } }
  const t0 = now(); const frames = fe.push(samples);
  let last = null;
  for (const f of frames) {
    last = fol.step(f);
    for (const a of con.onState(last)) postMessage(a);
  }
  const dt = now() - t0; workMs += dt; audioSec += samples.length / rate;
  // CPU en régimen: ventana móvil de ~5 s (sin la compilación inicial)
  winMs += dt; winSec += samples.length / rate; if (winSec >= 5) { cpuNow = 100 * winMs / 1000 / winSec; winMs = 0; winSec = 0; }
  if (now() - lastPost > 66) postState();
}

function postState(force) {
  if (!fol) return;
  lastPost = now();
  const st = fol.report(fol.lastF || { t: 0, silent: true, silentFor: 0, onset: 0 });
  const w = st.warning;
  postMessage({
    type: 'state', st, next: con.nextChange(st), mode: con.mode, autoAllowed: con.autoAllowed, proposal: con.proposal,
    applied: con.applied.section, upcoming: fol.upcoming(st.pos, 12),
    expected: w ? fol.upcoming(w.expectedPos, 10) : null,
    cpu: audioSec > 0 ? { msPerSec: workMs / audioSec, pct: cpuNow ?? 100 * workMs / 1000 / audioSec, total: 100 * workMs / 1000 / audioSec } : null,
    played: [...fol.played],
  });
}

onmessage = ({ data }) => {
  try {
    if (data.type === 'load') setup(data);
    else if (data.type === 'port') { tapPort = data.port; tapPort.onmessage = ({ data: d }) => { if (d.type === 'audio') { feed(d.samples); tapPort.postMessage({ type: 'buffer', samples: d.samples }, [d.samples.buffer]); } }; }
    else if (data.type === 'audio') feed(data.samples);
    else if (data.type === 'settings' && fol) { fol.opts.warnings = !!data.warnings; if (!data.warnings) fol.warning = null; }
    else if (data.type === 'cmd' && con) { for (const a of con.command(data.cmd, data.arg, fol.t)) postMessage(a); postState(true); }
    else if (data.type === 'calibrate') { const cal = calibrateWithClick(data.map, data.samples, data.sampleRate, { features: feOpts }); postMessage({ type: 'calibration', id: data.id, cal }); }
    else if (data.type === 'rec-start') rec = [];
    else if (data.type === 'rec-stop' && rec) {
      const n = rec.reduce((a, x) => a + x.length, 0), all = new Float32Array(n); let o = 0; for (const x of rec) { all.set(x, o); o += x.length; } rec = null;
      const cal = data.click ? calibrateWithClick({ ...map, calibration: null }, all, rate, { features: feOpts, bpm: data.bpm }) : calibrateFromTake({ ...map, calibration: null }, all, rate); map = { ...map, calibration: cal };
      postMessage({ type: 'calibration', cal });
    }
    else if (data.type === 'ensayo-start') ens = { fe: new FeatureExtractor(rate, feOpts), frames: [], sec: 0, lastPost: 0 };
    else if (data.type === 'ensayo-cancel') ens = null;
    else if (data.type === 'ensayo-stop' && ens) {
      // la canción empieza tras la cuenta de entrada (offset); el desfase fino (latencia) se busca ±0,2 s
      const frames = ens.frames; ens = null;
      const base = { ...data.map, ensayo: null, calibration: null };
      const ensayo = learnRehearsal(base, frames, { bpm: data.bpm, offset: data.offset });
      postMessage({ type: 'ensayo', ensayo, sec: frames.length ? frames[frames.length - 1].t : 0 });
    }
    else if (data.type === 'unload') { map = fe = fol = con = null; }
  } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); }
};
