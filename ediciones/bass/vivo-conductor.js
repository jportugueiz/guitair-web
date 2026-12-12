// GuitAIr · Modo Vivo · conductor: decide CUÁNDO aplicar cada escena a partir de la posición del seguidor.
//
// Pre-armado: el cambio queda hecho ANTES de la primera nota de la nueva sección. Se dispara en la
// última nota/compás de la sección anterior cuando el tiempo estimado hasta la frontera (a la velocidad
// con la que el músico viene tocando) cabe en la rampa, o en cuanto la última nota se apaga / el músico
// se detiene. Con "trails" en el motor, apagar delay/reverb no corta las colas.
// Política de seguridad (INFORME autopilot §3.5): sin confianza no hay cambio; +3 dB como máximo de
// golpe; rampa ≥ 600 ms en subidas; perdido = mantener escena; la mano del músico siempre gana.

import { safeTransition, sameParams, sectionRanges } from './vivo-map.js?v=vivo-3';
import { STATES } from './vivo-follower.js?v=vivo-3';

export class Conductor {
  constructor(map, follower, { targets, initial, clean, manual, ambiguous = 'esperado', leadBeats = 0.5, autoAllowed = true, backBars = 2 } = {}) {
    this.backBars = backBars;
    this.autoAllowed = autoAllowed;  // Bajo: el seguimiento automático exige calibración (GRABAR ENSAYO)
    this.ambiguous = ambiguous; this.leadBeats = leadBeats;      // 'esperado': pre-arma la sección siguiente del mapa aunque pueda repetirse/omitirse; 'reactivo': espera
    this.map = map; this.f = follower; this.targets = targets; this.R = sectionRanges(map);
    this.applied = { params: { ...(initial || targets[0]) }, section: 0 };
    this.clean = clean; this.manual = manual || null;
    this.mode = 'auto';            // auto | fuera (SOLO libre) | limpio
    this.blockUntil = -1;          // tras una acción manual: sin cambios automáticos hasta salir de esta sección
    this.history = []; this.proposal = null; this.lastSec = 0; this.secSince = 0;
  }

  commit(section, reason, t, extra = {}) {
    const target = extra.params || this.targets[section];
    const s = this.map.sections[section];
    const safe = safeTransition(this.applied.params, target, { transitionMs: s?.transitionMs ?? 300 });
    this.history.push({ params: this.applied.params, section: this.applied.section });
    // lo que queda aplicado es lo que suena (limitado por la política), no el destino crudo
    this.applied = { params: safe.params, section };
    const a = { type: 'commit', section, reason, t, params: safe.params, transitionMs: safe.transitionMs, notes: safe.notes, louder: safe.louder };
    return a;
  }

  /** Posibles secciones siguientes según el mapa (para saber si el pre-armado es inequívoco). */
  nextCandidates(k) {
    const c = [], s = this.map.sections[k], nx = this.map.sections[k + 1];
    if (nx) c.push(k + 1);
    if (s?.flags?.repeatable) c.push(k);
    if (nx?.flags?.skippable && this.map.sections[k + 2]) c.push(k + 2);
    return c;
  }

  /** Llamado en cada trama con el informe del seguidor. Devuelve acciones (commit / propuesta). */
  onState(st) {
    const out = [];
    if (st.section !== this.lastSec) { this.lastSec = st.section; this.secSince = st.t; this.followSince = null; }
    // evidencia = tiempo TOCADO siguiendo esta sección (el silencio de una pausa no es evidencia)
    const dt = this.lastT == null ? 0 : Math.min(0.1, st.t - this.lastT); this.lastT = st.t;
    if (st.state === STATES.FOLLOW) { if (this.followSince == null) { this.followSince = st.t; this.followPlay = 0; } else if (!st.silent) this.followPlay += dt; } else this.followSince = null;
    if (this.mode !== 'auto' || !this.autoAllowed) return out;
    if (st.frozen || st.state === STATES.FROZEN) return out;
    if (st.warning) return out;                                    // error del músico: la escena sigue al mapa, no al error
    const confident = st.state === STATES.FOLLOW;
    if (!confident) return out;                                     // sin confianza suficiente, no cambiar
    if (st.section <= this.blockUntil) return out;
    this.blockUntil = -1;
    const k = st.section, cur = this.applied;
    // 1) reactivo: ya estamos dentro de una sección cuya escena no suena (pre-armado perdido o ambiguo)
    // pre-armado hacia la siguiente pero el músico REPITE la sección (vuelve a su inicio): corregir
    if (k === this.armedFrom && cur.section !== k && st.state === STATES.FOLLOW && st.measure === this.R[k].m0 && this.armedMeasure === this.R[k].m1 - 1) { if (this.repeatSince == null) this.repeatSince = st.t; if (st.t - this.repeatSince > Math.max(0.6, 2 * st.secPerQ)) { this.armedFrom = null; this.repeatSince = null; } } else this.repeatSince = null;
    if (cur.section !== k && k !== this.armedFrom) {
      if (sameParams(cur.params, this.targets[k])) { this.applied.section = k; }
      else {
        const s = this.map.sections[k];
        if (s.flags?.neverAuto) return out;
        if (s.flags?.manual) { this.propose(k, st, out); return out; }
        // sucesor legal de lo que suena: 1 tiempo sostenido; cualquier otra sección: 1 compás entero de evidencia
        const legal = this.nextCandidates(cur.section).includes(k);
        const barSec = this.map.score.measures[st.measure].len * st.secPerQ;
        // hacia ATRÁS en el mapa (sin ser repetible) solo pasa si el músico vuelve de verdad: 2 compases
        const back = !legal && k < cur.section;
        const need = legal ? Math.max(0.5, 1.5 * st.secPerQ) : back ? Math.max(3, this.backBars * barSec) : Math.max(1.5, barSec);
        if (this.followSince != null && this.followPlay >= need) { this.armedFrom = null; out.push(this.commit(k, 'reactivo', st.t)); }
        return out;
      }
    }
    if (cur.section !== k) return out;                               // ya pre-armado: esperando la frontera
    this.armedFrom = null;
    // 2) pre-armado hacia la siguiente sección
    const cands = this.nextCandidates(k).filter(j => j !== k || this.map.sections[k].flags?.repeatable);
    if (!cands.length) return out;
    const differs = cands.filter(j => !sameParams(cur.params, this.targets[j]));
    if (!differs.length) return out;
    const unique = cands.every(j => sameParams(this.targets[j], this.targets[cands[0]]));
    if (!unique && this.ambiguous !== 'esperado') return out;       // frontera ambigua (repetible/omitible): reactivo
    const n = cands.includes(k + 1) ? k + 1 : cands[0], sn = this.map.sections[n];
    if (sameParams(cur.params, this.targets[n])) return out;
    if (sn.flags?.neverAuto) return out;
    const r = this.R[k], meas = this.map.score.measures;
    const lastM = meas[r.m1 - 1], qb = r.q1;
    if (st.qNow < lastM.q - 1e-6 && (qb - st.qNow) > lastM.len) return out;   // solo en el último compás
    if (sn.flags?.manual) { this.propose(n, st, out); return out; }
    const safe = safeTransition(cur.params, this.targets[n], { transitionMs: sn.transitionMs ?? 300 });
    const rem = (qb - st.qNow) * st.secPerQ;                         // s hasta la frontera, a la velocidad actual
    const evs = this.f.ref.events, isLastNote = (() => { for (let i = st.pos + 1; i < evs.length && evs[i].section === k; i++) if (evs[i].kind === 'note') return false; return true; })();
    const ended = isLastNote && st.silentFor >= 0.12;               // la última nota se apagó / el músico se detuvo
    const lead = Math.max(0.06, this.leadBeats * st.secPerQ);       // margen por la latencia del seguidor
    if (ended || rem <= safe.transitionMs / 1000 + lead) { this.armedFrom = k; this.armedPos = st.pos; this.armedMeasure = st.measure; out.push(this.commit(n, ended ? 'prearmado-silencio' : 'prearmado', st.t)); }
    return out;
  }
  propose(k, st, out) { if (this.proposal?.section !== k) { this.proposal = { section: k, t: st.t }; out.push({ type: 'propose', section: k, t: st.t }); } }

  // ---------------------------------------------------------------- acciones del músico (siempre ganan)
  command(cmd, arg, t = 0) {
    const out = [];
    if (cmd === 'fuera') {                 // SOLO libre: congela el mapa y pasa a la escena manual elegida
      this.mode = 'fuera'; this.saved = { ...this.applied }; this.f.freeze();
      const params = arg?.params || this.manual || this.applied.params;
      out.push(this.commit(this.applied.section, 'fuera-del-mapa', t, { params }));
    } else if (cmd === 'volver') {         // vuelve al punto congelado con la escena que correspondía allí
      const k = this.f.frozen ? this.f.ref.events[this.f.frozen.pos].section : this.applied.section;
      this.f.resume(); this.mode = 'auto';
      out.push(this.commit(k, 'retorno', t));
    } else if (cmd === 'saltar') {
      this.f.jumpToSection(arg); this.mode = 'auto'; out.push(this.commit(arg, 'salto', t));
    } else if (cmd === 'anular') {          // deshace el último cambio y bloquea hasta la próxima sección
      const prev = this.history.pop();
      if (prev) { const safe = safeTransition(this.applied.params, prev.params, {}); this.applied = { params: safe.params, section: this.applied.section }; out.push({ type: 'commit', section: this.applied.section, reason: 'anulado', t, params: safe.params, transitionMs: safe.transitionMs }); }
      this.blockUntil = this.lastSec;
    } else if (cmd === 'limpio') {          // TODO LIMPIO: escena limpia y la IA en pausa
      this.mode = 'limpio'; out.push(this.commit(this.applied.section, 'todo-limpio', t, { params: this.clean || this.targets[0] }));
    } else if (cmd === 'reanudar') { this.mode = 'auto'; this.blockUntil = this.lastSec; }
    else if (cmd === 'escena') {            // el músico toca una escena en pantalla
      out.push(this.commit(this.applied.section, 'manual', t, { params: arg.params })); this.blockUntil = this.lastSec;
    } else if (cmd === 'aceptar-propuesta' && this.proposal) { out.push(this.commit(this.proposal.section, 'propuesta-aceptada', t)); this.proposal = null; }
    else if (cmd === 'seguir') { this.f.acceptDeviation(); }
    return out;
  }

  /** "→ CORO en 2 compases" / "→ CORO al terminar esta frase". */
  nextChange(st) {
    const k = st.section;
    for (let j = k + 1; j < this.map.sections.length; j++) {
      if (sameParams(this.applied.params, this.targets[j]) && j === k + 1 && !this.map.sections[j].scene && !(this.map.sections[j].events || []).length) continue;
      if (!sameParams(this.targets[j], this.targets[j - 1]) || this.map.sections[j].scene) {
        const bars = this.R[j].m0 - st.measure - 1;
        return { section: j, name: this.map.sections[j].name, bars, phrase: bars <= 0, measure: this.R[j].m0 + 1, manual: !!(this.map.sections[j].flags?.manual || this.map.sections[j].flags?.neverAuto) };
      }
    }
    return null;
  }
}
