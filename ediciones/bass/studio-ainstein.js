// GuitAIr Studio · AInstein ingeniero de mezcla y máster.
// Clona el criterio del AInstein de BENZAI AUDIO (estudio-ainstein, 11-12-2026) y lo aplica a la sesión real del estudio:
// faders, panorama, tira BENZAI (EQ + compresor), envíos, automatización, limpieza de clips y cadena del master.
// Seguridad (igual que BENZAI): AInstein PROPONE con su motivo medido → el usuario PRUEBA (escucha antes/después) y
// APRUEBA o DESCARTA → AInstein VERIFICA midiendo el render del programa completo. Cada aprobación es un paso de Ctrl+Z.
import * as C from './studio-ainstein-core.js?v=ain-50';
import { saveAudio } from './studio-store.js?v=studio-pro-7';
import { eqDefaults, compDefaults, formatDb } from './studio-benzai.js?v=ain-50';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f1 = v => Number.isFinite(v) ? v.toFixed(1).replace('.', ',').replace('-', '−') : '—';
const sg = v => Number.isFinite(v) ? (v > 0 ? '+' : '') + f1(v) : '—';
const db2g = d => Math.pow(10, d / 20);
const pausa = () => new Promise(r => setTimeout(r, 0));
const isAudio = t => (t.kind || 'audio') === 'audio';

let S, dlg, body, st = { tab: 'mezcla', analisis: null, props: [], prueba: null, master: null, verif: null, serie: [], player: null, ocupado: false };

export function initAInstein(studio) {
  S = studio;
  dlg = document.createElement('dialog'); dlg.id = 'ai-panel'; dlg.className = 'ai-panel'; dlg.setAttribute('aria-label', 'AInstein ingeniero');
  dlg.innerHTML = `<header><b>AInstein</b><span>ingeniero de mezcla y máster</span><button class="ai-x" title="Cerrar">✕</button></header>
    <nav class="ai-tabs"><button data-t="mezcla" class="on">Mezcla</button><button data-t="master">Máster</button><button data-t="diag">Diagnóstico</button></nav>
    <div class="ai-body"></div><footer class="ai-foot" aria-live="polite"></footer>`;
  document.body.append(dlg); body = dlg.querySelector('.ai-body');
  dlg.querySelector('.ai-x').onclick = () => { pararPlayer(); dlg.close(); };
  dlg.querySelectorAll('.ai-tabs button').forEach(b => b.onclick = () => { st.tab = b.dataset.t; dlg.querySelectorAll('.ai-tabs button').forEach(x => x.classList.toggle('on', x === b)); pintar(); });
  document.getElementById('ai-open')?.addEventListener('click', abrir);
  const tab = document.getElementById('b-ainstein');
  if (tab) { tab.innerHTML = `<p class="hint"><b>AInstein ingeniero</b> propone niveles por función, panorama, EQ, compresión, limpieza de zumbido, espacio para la voz, dúo de guitarras, envíos y el máster a un destino. Tú lo pruebas y lo apruebas; después lo verifica midiendo.</p><button class="wide" id="ai-open2">Abrir AInstein</button>`; tab.querySelector('#ai-open2').onclick = abrir; }
  setInterval(muestrearLimitador, 100);
  window.__ainstein = { abrir, analizar, st, aprobar, probar, descartar, alternar, prepararMaster, verificarMaster, proponer: () => st.props, C };
}
function abrir() { if (!dlg.open) dlg.show(); pintar(); }
function pie(t) { const f = dlg.querySelector('.ai-foot'); f.textContent = t; S.status('AInstein: ' + t); }

// ---------- medición en un Worker (el render largo no congela la interfaz) ----------
let worker = null, pedidos = new Map(), nPedido = 0;
function medir(chs, hz) {
  try { worker ??= new Worker(new URL('./studio-ainstein-worker.js?v=ain-50', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { const p = pedidos.get(data.id); pedidos.delete(data.id); data.error ? p?.[1](new Error(data.error)) : p?.[0](data.medida); }; }
  catch { return Promise.resolve(C.medirPrograma(chs, hz)); }
  const id = ++nPedido, copia = chs.map(c => Float32Array.from(c));
  return new Promise((ok, mal) => { pedidos.set(id, [ok, mal]); worker.postMessage({ id, chs: copia, hz }, copia.map(c => c.buffer)); });
}
const medirBuf = b => medir([...Array(Math.min(2, b.numberOfChannels))].map((_, i) => b.getChannelData(i)), b.sampleRate);

// ---------- lectura de la sesión ----------
// Fuente de una pista antes del fader: suma de sus clips con su ganancia de clip, en la línea de tiempo de la sesión.
function fuente(t, hz, fin) {
  const nch = Math.min(2, Math.max(1, ...t.clips.map(c => c.buf.numberOfChannels))), n = Math.ceil(fin * hz), chs = Array.from({ length: nch }, () => new Float32Array(n));
  for (const c of t.clips) {
    const g = db2g(c.gain || 0), rate = c.buf.sampleRate, r = rate / hz, a = Math.round(c.start * hz), m = Math.min(n - a, Math.round(c.dur * hz)), o = c.offset * rate;
    for (let ch = 0; ch < nch; ch++) { const d = c.buf.getChannelData(Math.min(ch, c.buf.numberOfChannels - 1)), out = chs[ch]; for (let i = Math.max(0, -a); i < m; i++) { const k = Math.floor(o + i * r); if (k < d.length) out[a + i] += d[k] * g; } }
  }
  return chs;
}
const fin = () => S.P.tracks.reduce((e, t) => t.clips.reduce((x, c) => Math.max(x, c.start + c.dur), e), 0);

async function analizar() {
  if (st.ocupado) return; st.ocupado = true;
  try {
    const hz = S.ac.sampleRate, end = fin(); if (!(end > 1)) { pie('No hay audio en la sesión para analizar.'); return; }
    const pistas = [], lista = S.P.tracks.filter(t => isAudio(t) && t.clips.length);
    for (const [i, t] of lista.entries()) {
      pie(`Escuchando «${t.name}» (${i + 1}/${lista.length})…`); await pausa();
      const chs = fuente(t, hz, end), r = C.rasgos(chs, hz), papel = st.analisis?.pistas.find(p => p.id === t.id && p.manual)?.papel ?? C.inferirPapel(t.name, r).papel;
      const amp = C.amplitud(chs), bandas = C.energiaBandas(chs, hz).map(f => f.map(v => C.dbOf(v)));
      const p = { id: t.id, nombre: t.name, papel, por: C.inferirPapel(t.name, r).por, rasgos: r, bandas, lado: C.ladoDe(t.name), mute: t.mute, mono: null, zumbido: [] };
      p.balance = { obj: C.ventanasRms(amp, Math.round(hz / 4)) };  // el objetivo depende de la formación
      p.m12 = C.a12k(amp, hz);  // mono a 12 kHz para el dúo de guitarras (BENZAI duo-guitarras.js)
      if (chs.length > 1) { const am = C.analizadorMono(hz); for (let k = 0; k < chs[0].length; k++) am.muestra(chs[0][k], chs[1][k]); p.mono = am.terminar(); }
      // zumbido de red por cada audio (buffer) de la pista
      for (const c of t.clips) {
        if (p.zumbido.some(z => z.buf === c.buf)) continue;
        const ch = [...Array(c.buf.numberOfChannels)].map((_, k) => c.buf.getChannelData(k)), q = C.segundoSilencioso(ch, c.buf.sampleRate);
        if (!q || q.db > -30) continue;
        try { const plan = C.planZumbido(ch, c.buf.sampleRate, q.segundo); if (plan.cobertura.some(v => v > .5)) p.zumbido.push({ buf: c.buf, segundo: q.segundo, frecuencia: plan.frecuencia, plan, cobertura: Math.max(...plan.cobertura) }); } catch { }
      }
      pistas.push(p);
    }
    // Tramo de verificación: el programa completo hasta 90 s; si es más largo, los 60 s con más energía (se dice en el informe).
    const nv = Math.max(...pistas.map(p => p.balance.obj.rms.length)), suma = new Float64Array(nv);
    for (const p of pistas) p.balance.obj.rms.forEach((v, i) => suma[i] += 10 ** (v / 10));
    let tramo = [0, end];
    if (end > 90) { const w = 240; let acc = 0, mejor = -1, ini = 0; for (let i = 0; i < nv; i++) { acc += suma[i] - (i >= w ? suma[i - w] : 0); if (i >= w - 1 && acc > mejor) { mejor = acc; ini = i - w + 1; } } tramo = [ini / 4, Math.min(end, ini / 4 + 60)]; }
    st.analisis = { pistas, hz, fin: end, tramo, cuando: Date.now() };
    proponer(); pie(`Analicé ${pistas.length} pistas. Revisa cada propuesta, pruébala y apruébala.`);
  } finally { st.ocupado = false; pintar(); }
}

// ---------- propuestas de mezcla ----------
function proponer() {
  const A = st.analisis; if (!A) return; const pistas = A.pistas, por = id => S.P.tracks.find(t => t.id === id), props = [];
  const activos = pistas.filter(p => !(p.papel === 'di' && p.mute));
  const n = papel => activos.filter(p => p.papel === papel).length;
  const hayBajo = n('bajo') > 0, hayBombo = n('bombo') > 0 || n('bateria') > 0, hayVoz = activos.some(p => C.esVoz(p.papel)), amps = activos.filter(p => p.papel === 'electrica');
  // DI con toma amplificada: suena la amplificada (la DI queda para re-amplificar). GuitAIr.
  const dis = pistas.filter(p => p.papel === 'di');
  const diItems = dis.filter(p => !p.mute && amps.length).map(p => ({ id: p.id, k: 'mute', v: true, txt: `${p.nombre}: silenciar la DI; ya hay guitarra amplificada (${amps.map(a => a.nombre).join(', ')}). La DI queda para re-amplificar.` }));
  // 1 niveles por función · BENZAI nivel_pista.py + objetivos de preparar_banda.py / heart-mezclar.py
  const niveles = [], pan = [];
  const grupos = {}; for (const p of activos) (grupos[p.papel] ??= []).push(p);
  const objetivoDe = p => { const R = C.PAPELES[p.papel] ?? C.PAPELES.otro, enPar = (grupos[p.papel]?.length ?? 0) >= 2 && R.par; return enPar || !R.objetivoSola ? R.objetivo : R.objetivoSola; };
  const medidas = new Map(activos.filter(p => !(p.papel === 'di' && amps.length)).map(p => [p, C.balanceDePartida(p.balance.obj, objetivoDe(p), Math.round(A.hz / 4))]));
  const desplazamiento = C.desplazamientoComun([...medidas].map(([p, b]) => ({ objetivo: objetivoDe(p), ...b })));
  for (const p of activos) {
    if (p.papel === 'di' && amps.length) continue;
    const R = C.PAPELES[p.papel] ?? C.PAPELES.otro, enPar = (grupos[p.papel]?.length ?? 0) >= 2 && R.par, objetivo = objetivoDe(p);
    const b = C.aplicarDesplazamiento(medidas.get(p), objetivo, desplazamiento);
    p.fader = b.db; niveles.push({ id: p.id, k: 'vol', v: b.db, txt: `${p.nombre} · ${R.nombre}: ${formatDb(b.db)} dB (objetivo ${f1(objetivo)} dBFS RMS, ${b.criterio}${Number.isFinite(b.p70) ? `, medido ${f1(b.p70)}` : ''}${desplazamiento > 0 && Number.isFinite(b.p70) ? `; todo ${f1(-desplazamiento)} dB para que ninguna pase de +3 sin romper el balance` : ''}) · ${R.origen}${desplazamiento > 0 && Number.isFinite(b.p70) ? ' + GuitAIr' : ''}` });
    // panorama: pares L/R de BENZAI (±0,8 eléctricas, ±0,75 acústicas); pista sola de guitarra a −0,25 y solista a +0,25 (GuitAIr)
    const pr_ = C.panoramaDe(p.papel, p, grupos[p.papel], hayVoz), pv = pr_.pan;
    pan.push({ id: p.id, k: 'pan', v: pv, txt: `${p.nombre}: ${Math.abs(pv) < .01 ? 'centro' : (pv < 0 ? 'L' : 'R') + Math.round(Math.abs(pv) * 100)}${pr_.par ? ' (par L/R · BENZAI)' : pr_.motivo ? ` (${pr_.motivo})` : ''}` });
  }
  // Voz sobre el arreglo (GuitAIr): con muchas fuentes sostenidas (cuerdas, acústicas, bajo) el objetivo fijo de la voz
  // (−23 dBFS RMS) la deja enterrada: en Heart (AlbumDB) la voz quedó 5–6,5 dB por debajo del máster profesional.
  const vozArreglo = C.vozSobreArreglo(activos.filter(p => Number.isFinite(p.fader) && p.fader > -100).map(p => ({ id: p.id, voz: C.esVoz(p.papel), rms: p.balance.obj.rms, fader: p.fader })));
  if (vozArreglo.subir > 0) {
    for (const it of niveles) { const p = activos.find(q => q.id === it.id); if (p && C.esVoz(p.papel) && it.v > -100) { it.v = Math.round((it.v + vozArreglo.subir) * 10) / 10; p.fader = it.v; it.txt += ` · +${f1(vozArreglo.subir)} dB: en los pasajes con voz quedaba ${f1(-vozArreglo.ratio)} dB por debajo de la suma del arreglo (GuitAIr)`; } }
    const exceso = Math.max(...niveles.filter(i => i.v > -100).map(i => i.v)) - 3;
    if (exceso > 0) for (const it of niveles) if (it.v > -100) { it.v = Math.round((it.v - exceso) * 10) / 10; const p = activos.find(q => q.id === it.id); if (p) p.fader = it.v; }
  }
  props.push({ id: 'niveles', titulo: 'Niveles por función', desc: 'Faders de partida medidos sobre los pasajes tocados (percentil 70 del RMS cada 250 ms, ±15/+3 dB). Igual que BENZAI en Extraordinary y Heart.', items: [...diItems, ...niveles], tras: 'premaster' });
  props.push({ id: 'pan', titulo: 'Panorama', desc: 'Voz, bajo, bombo y caja al centro; pares de guitarras abiertos; cuerdas en la disposición de BENZAI (violines a la izquierda, viola y cello a la derecha).', items: pan });
  // 2 EQ y compresión por función (GuitAIr; BENZAI no ecualiza ni comprime pistas)
  const eqs = [], comps = [];
  for (const p of activos) {
    if (p.papel === 'di' && amps.length) continue;
    const e = C.proponerEq(p.papel, p.rasgos, { hayBajo, hayBombo });
    eqs.push({ id: p.id, k: 'eq', v: e.eq, txt: `${p.nombre}: paso alto ${e.eq.hp} Hz${e.notas.length ? ' · ' + e.notas.join(' · ') : ''}` });
    const c = C.proponerCompresor(p.papel, p.rasgos);
    if (c && !c.off) comps.push({ id: p.id, k: 'comp', v: c, txt: `${p.nombre}: ${c.ratio}:1, umbral ${f1(c.thr)} dB, ataque ${c.att} ms, ganancia ${sg(c.makeup)} dB · ${c.motivo}` });
    else if (c?.off) comps.push({ id: p.id, k: null, txt: `${p.nombre}: sin compresor (${c.motivo})`, info: true });
  }
  props.push({ id: 'eq', titulo: 'EQ por función', desc: 'Paso alto según la fuente y correcciones de ±2 dB como máximo cuando el espectro medido lo pide. Escucha antes de aprobar.', items: eqs });
  props.push({ id: 'comp', titulo: 'Compresión', desc: 'Umbral 6 dB bajo los picos habituales. Las guitarras saturadas no se comprimen.', items: comps });
  // 3 envíos (GuitAIr): sólo si la pista no tiene envíos propios
  const env = [];
  for (const p of activos) { const t = por(p.id), R = C.PAPELES[p.papel] ?? C.PAPELES.otro; if (!t || (p.papel === 'di' && amps.length)) continue; if (!(t.rev > 0) && R.rev > 0) env.push({ id: p.id, k: 'rev', v: R.rev, txt: `${p.nombre}: reverb ${Math.round(R.rev * 100)} %` }); if (!(t.dly > 0) && R.dly > 0) env.push({ id: p.id, k: 'dly', v: R.dly, txt: `${p.nombre}: delay ${Math.round(R.dly * 100)} %` }); }
  props.push({ id: 'envios', titulo: 'Envíos a reverb y delay', desc: 'Profundidad por función; bombo, bajo y DI quedan secos.', items: env });
  // 4 espacio para la voz · BENZAI espacio-voz.js + heart-automatizar.mjs
  const voces = activos.filter(p => C.esVoz(p.papel)), apoyos = activos.filter(p => ['electrica', 'acustica', 'di'].includes(p.papel) && !(p.papel === 'di' && amps.length));
  if (voces.length && apoyos.length) props.push({ id: 'voz', titulo: 'Espacio para la voz', desc: `Cuando ${voces.map(v => v.nombre).join(' + ')} y las guitarras coinciden de forma sostenida en al menos dos bandas (250 Hz–6,4 kHz), retiro hasta 1,5 dB de ${apoyos.map(a => a.nombre).join(', ')} y lo devuelvo en las pausas. Se escribe como automatización de volumen.`, items: [{ k: 'voz', voces: voces.map(v => v.id), apoyos: apoyos.map(a => a.id), txt: 'Automatización de volumen en las guitarras de apoyo (rampas de 0,14 s; 1 s mínimo entre gestos).' }] });
  // 5 dúo de guitarras · BENZAI duo-guitarras.js
  const gtr = activos.filter(p => p.m12 && C.esGuitarra(p.papel) && !(p.papel === 'di' && amps.length));
  const dobles = gtr.length === 2 && gtr[0].papel === gtr[1].papel && gtr[0].papel !== 'solista' && (gtr[0].lado * gtr[1].lado < 0);
  if (gtr.length === 2 && !dobles) {
    try {
      const d = C.leerDuo(gtr[0].m12, gtr[1].m12), firmes = d.pasajes.filter(x => x.pista), mov = d.pasajes.filter(x => x.faders.some(v => v < 0)).length;
      props.push({ id: 'duo', titulo: 'Dúo de guitarras', desc: d.pista ? `«${gtr[d.pista - 1].nombre}» lleva la línea en la mayoría de los pasajes (${firmes.length} de ${d.pasajes.length} con evidencia). En ${mov} pasajes propongo bajar hasta 1,5 dB la otra guitarra.` : `Las dos guitarras se reparten el protagonismo (${firmes.length} pasajes con evidencia). En ${mov} pasajes propongo bajar hasta 1,5 dB la que acompaña.`, items: mov ? [{ k: 'duo', ids: gtr.map(g => g.id), pasajes: d.pasajes, txt: 'Automatización de volumen por pasajes de 2 s (rampas de 0,18 s). Es una pista para el ingeniero, no una partitura.' }] : [] });
    } catch (e) { props.push({ id: 'duo', titulo: 'Dúo de guitarras', desc: e.message, items: [] }); }
  }
  // 6 limpieza de zumbido · BENZAI limpieza-zumbido.js
  const zz = []; for (const p of pistas) for (const z of p.zumbido) zz.push({ id: p.id, k: 'zumbido', z, txt: `${p.nombre}: zumbido estable de ${z.frecuencia} Hz (referencia en ${f1(z.segundo)} s, presente en ${Math.round(z.cobertura * 100)} % de la toma).` });
  if (zz.length) props.push({ id: 'zumbido', titulo: 'Limpiar zumbido', desc: 'Se retira sólo la parte periódica de 50/60 Hz y armónicos que mantiene fase y nivel. Escucha «Ruido retirado»: si oyes notas del instrumento, descarta.', items: zz, escucha: true });
  // 7 mono por pista (información · BENZAI mono-archivo.js)
  const mono = pistas.filter(p => p.mono && p.mono.estado === 'revisar').map(p => ({ id: p.id, k: null, info: true, txt: `${p.nombre}: en mono pierde ${f1(-p.mono.db)} dB en ${p.mono.zona} hacia ${f1(p.mono.inicio)} s. Escúchala en estéreo y en mono (botón MONO del master) antes de corregir.` }));
  if (mono.length) props.push({ id: 'mono', titulo: 'Compatibilidad mono', desc: 'Pistas estéreo cuya suma a mono pierde 6 dB o más en algún pasaje.', items: mono });
  for (const pr of props) for (const it of pr.items) it.on = !it.info;
  st.props = props;
}

// ---------- aplicar cambios a la sesión real ----------
function aplicarItem(it) {
  const t = S.P.tracks.find(x => x.id === it.id);
  if (it.k === 'vol' && t) { t.vol = it.v; if (t.auto?.vol?.pts?.length) desplazarCarril(t, it.v); }
  else if (it.k === 'pan' && t) t.pan = it.v;
  else if (it.k === 'mute' && t) t.mute = it.v;
  else if (it.k === 'eq' && t) t.eq = eqDefaults({ ...t.eq, ...it.v });
  else if (it.k === 'comp' && t) t.comp = compDefaults({ ...t.comp, ...it.v, sc: t.comp.sc });
  else if ((it.k === 'rev' || it.k === 'dly') && t) t[it.k] = it.v;
  else if (it.k === 'premaster') for (const x of S.P.tracks) { if (isAudio(x) && x.vol > -144) { x.vol = Math.round((x.vol + it.v) * 10) / 10; if (x.auto?.vol?.pts?.length) for (const q of x.auto.vol.pts) q.v = Math.round((q.v + it.v) * 100) / 100; } }
  else if (it.k === 'voz') escribirEspacioVoz(it);
  else if (it.k === 'duo') escribirDuo(it);
  else if (it.k === 'zumbido') limpiarZumbido(it);
}
// Una automatización de volumen existente se desplaza junto con el fader (se conserva su forma).
function desplazarCarril(t, nuevo) { const pts = t.auto.vol.pts, base = pts[0].v; for (const q of pts) q.v = Math.round((q.v - base + nuevo) * 100) / 100; }
// Carril por gestos: lista de {t, db, rampa} relativos al fader; se combina con lo ya escrito por AInstein tomando el mayor retiro.
function escribirGestos(t, gestos, motivo) {
  const prev = t.__aiGestos ?? [], todos = [...prev, gestos], paso = .05, end = fin(), puntos = [];
  const valor = (lista, x) => { let v = 0, prev = 0, g0 = null; for (const g of lista) { if (g.t > x) break; prev = v; v = g.db; g0 = g; } if (!g0) return 0; const k = Math.min(1, (x - g0.t) / (g0.rampa || .14)); return prev + (v - prev) * k; };
  let ant = null;
  for (let x = 0; x <= end + paso; x += paso) { const v = Math.min(0, ...todos.map(l => valor(l, x))), r = Math.round(v * 100) / 100; if (ant === null || r !== ant.v) { if (ant && x - paso > ant.t + 1e-6) puntos.push({ t: +(x - paso).toFixed(3), v: ant.v }); puntos.push({ t: +x.toFixed(3), v: r }); ant = { t: x, v: r }; } }
  t.__aiGestos = todos;
  t.auto.vol = { pts: puntos.map(q => ({ t: q.t, v: Math.round((t.vol + q.v) * 100) / 100, c: 0 })) };
  if (!t.autoShow.includes('vol')) t.autoShow.push('vol'); if (t.autoMode === 'off') t.autoMode = 'read';
  t.aiNota = motivo;
}
function escribirEspacioVoz(it) {
  const A = st.analisis, hz = A.hz, salto = Math.round(hz / 4), pista = id => A.pistas.find(p => p.id === id), tr = id => S.P.tracks.find(t => t.id === id);
  const lin = (p, w, k) => 10 ** ((p.bandas[w]?.[k] ?? -120) / 10) * 10 ** (tr(p.id).vol / 10);
  const nv = Math.max(...it.voces.concat(it.apoyos).map(id => pista(id).bandas.length)), energia = [];
  for (let w = 0; w < nv; w++) energia.push([[0, 1, 2, 3, 4, 5].map(k => Math.round(C.dbOf(it.voces.reduce((s, id) => s + lin(pista(id), w, k), 0)) * 100) / 100), ...it.apoyos.map(id => [0, 1, 2, 3, 4, 5].map(k => Math.round(C.dbOf(lin(pista(id), w, k)) * 100) / 100))]);
  const ev = C.planEspacioVoz(energia, it.apoyos.length), gestos = ev.slice(1).map(e => ({ t: e.i * salto / hz, db: e.db, rampa: .14 }));
  it.resultado = `${gestos.filter(g => g.db < 0).length} retiros en ${f1(A.fin)} s`;
  for (const id of it.apoyos) escribirGestos(tr(id), gestos, 'Espacio para la voz (AInstein · BENZAI espacio-voz)');
}
function escribirDuo(it) {
  const tr = id => S.P.tracks.find(t => t.id === id);
  it.ids.forEach((id, i) => { const g = []; let prev = 0; for (const p of it.pasajes) { if (p.faders[i] !== prev) { g.push({ t: p.inicio, db: p.faders[i], rampa: .18 }); prev = p.faders[i]; } } if (g.length) escribirGestos(tr(id), g, 'Dúo de guitarras (AInstein · BENZAI duo-guitarras)'); });
}
function limpiarZumbido(it) {
  const b = it.z.buf, ctx = S.ac, nb = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), o = nb.getChannelData(c); for (let i = 0; i < d.length; i++) o[i] = d[i] - it.z.plan.retirado(i, c); }
  nb.__id = (b.__id || 'x') + '-limpia-' + Math.random().toString(36).slice(2, 6);
  for (const t of S.P.tracks) { for (const c of t.clips) if (c.buf === b) c.buf = nb; for (const k of t.takes || []) if (k.clip.buf === b) k.clip.buf = nb; }
  saveAudio('b:' + nb.__id, [...Array(nb.numberOfChannels)].map((_, i) => nb.getChannelData(i))).catch(() => { });
  it.limpia = nb;
}

// ---------- probar / aprobar / descartar ----------
function probar(pid) {
  const pr = st.props.find(p => p.id === pid) ?? (pid === 'master' ? st.master?.prop : null); if (!pr) return;
  if (st.prueba) descartar(true);
  const antes = S.snapshot();
  for (const it of pr.items) if (it.on && it.k) aplicarItem(it);
  S.rebuild(); st.prueba = { pr, antes, despues: S.snapshot(), vista: 'despues' };
  pie(`Probando «${pr.titulo}». Escucha y alterna ANTES / DESPUÉS; luego aprueba o descarta.`); pintar();
}
function alternar() { const p = st.prueba; if (!p) return; p.vista = p.vista === 'despues' ? 'antes' : 'despues'; S.restore(S.clone(p.vista === 'despues' ? p.despues : p.antes)); pie(p.vista === 'despues' ? 'Escuchas la propuesta (DESPUÉS).' : 'Escuchas tu mezcla anterior (ANTES).'); pintar(); }
function descartar(silencio) { const p = st.prueba; if (!p) return; S.restore(S.clone(p.antes)); st.prueba = null; if (!silencio) { pie(`Descartado «${p.pr.titulo}». La sesión volvió a como estaba.`); pintar(); } }
async function aprobar() {
  const p = st.prueba; if (!p) return;
  if (p.vista !== 'despues') S.restore(S.clone(p.despues));
  S.pushUndo(p.antes); st.prueba = null; p.pr.aprobada = Date.now();
  st.ocupado = true; pie(`Aprobado «${p.pr.titulo}». Verificando con el render del programa…`); pintar();
  try { await verificarMezcla(p.pr); } finally { st.ocupado = false; pintar(); }
}
// Verificación: (1) los valores quedaron en la sesión; (2) el premáster renderizado no llega a −0,5 dBFS (BENZAI evaluarEscucha).
async function verificarMezcla(pr) {
  const fallos = [];
  for (const it of pr.items.filter(i => i.on && i.k)) { const t = S.P.tracks.find(x => x.id === it.id); if (!t) continue; if (it.k === 'vol' && Math.abs(t.vol - it.v) > .05) fallos.push(t.name + ' fader'); if (it.k === 'pan' && Math.abs(t.pan - it.v) > .01) fallos.push(t.name + ' pan'); if (it.k === 'eq' && !t.eq.on) fallos.push(t.name + ' EQ'); if (it.k === 'comp' && !t.comp.on) fallos.push(t.name + ' compresor'); }
  const [a, b] = st.analisis?.tramo ?? [0, fin()], m = await medirPremaster(a, b), pico = m.picoMuestra, ok = !fallos.length && pico < -.5, alcance = b - a < fin() - .5 ? `los 60 s más fuertes (${f1(a)}–${f1(b)} s)` : 'programa completo';
  pr.verificacion = { ok, fallos, medida: m, texto: (fallos.length ? 'No quedaron aplicados: ' + fallos.join(', ') + '. ' : 'Valores confirmados en la sesión. ') + `Premáster (${alcance}, limitador apagado): ${f1(m.integrado)} LUFS, pico ${f1(pico)} dBFS, pico verdadero ${f1(m.truePeak)} dBTP, correlación ${m.correlacion.toFixed(2).replace('.', ',')}.` + (pico >= -.5 ? ' El premáster llega a 0 dBFS: aplica el ajuste de premáster.' : '') };
  // BENZAI heart-mezclar/extraordinary: el premáster se deja con el pico en −6 dBFS antes del máster.
  if (pr.tras === 'premaster' || pico >= -.5) {
    const d = Math.round((-6 - pico) * 10) / 10;
    st.props = st.props.filter(x => x.id !== 'premaster');
    if (Math.abs(d) >= 1) st.props.splice(st.props.indexOf(pr) + 1, 0, { id: 'premaster', titulo: 'Premáster a −6 dBFS de pico', desc: `El pico del premáster está en ${f1(pico)} dBFS. Muevo todos los faders ${sg(d)} dB (y su automatización) para dejar 6 dB de margen antes del máster, como BENZAI en Extraordinary y Heart.`, items: [{ k: 'premaster', v: d, on: true, txt: `Todas las pistas ${sg(d)} dB` }] });
  }
  pie(pr.verificacion.texto); pintar();
}
async function medirPremaster(a = 0, b = fin()) { const lim = S.P.limiter; S.P.limiter = false; try { const out = await S.render0(null, a, b); S.P.limiter = lim; return await medirBuf(out); } finally { S.P.limiter = lim; } }

// ---------- máster ----------
async function prepararMaster(destKey = st.master?.dest ?? 'streaming', estilo = st.master?.estilo ?? 'banda', tono = st.master?.tono ?? false) {
  if (st.ocupado) return; st.ocupado = true;
  try {
    const d = C.DESTINOS[destKey]; pie('Midiendo el premáster completo (limitador apagado)…'); await pausa();
    // Se mide con el master en 0 dB y sin compresor de bus para partir de la mezcla.
    const guard = { vol: S.P.masterVol, comp: S.P.masterComp }; S.P.masterVol = 0; S.P.masterComp = compDefaults({ ...S.P.masterComp, on: false });
    let pre; try { pre = await medirPremaster(); } finally { S.P.masterVol = guard.vol; S.P.masterComp = guard.comp; }
    const plan = C.planMaster(pre, d, estilo, { tono });
    const items = [];
    if (plan.ganancia !== undefined) {
      items.push({ k: 'm.vol', v: plan.ganancia, on: true, txt: `Ganancia del master ${sg(plan.ganancia)} dB` });
      const txtBus = g => `Compresor de bus 2:1, umbral ${f1(g.thr)} dB (P90 de 400 ms − 4 dB), ataque 30 ms, liberación automática, paso alto lateral 100 Hz`;
      if (plan.glueOpcional) items.push({ k: 'm.comp', v: { on: false }, on: true, txt: 'Compresor de bus apagado: a igual sonoridad quitaba unos 2 LU de LRA sin mejorar el PLR (medido con la cadena real)' }, { k: 'm.comp', v: plan.glue, on: false, txt: `Opcional · ${txtBus(plan.glue)}. Si lo marcas, la verificación reajusta la ganancia y lo retira si el LRA cae más de lo que permite el estilo` });
      else items.push({ k: 'm.comp', v: plan.glue ? plan.glue : { on: false }, on: true, txt: plan.glue ? txtBus(plan.glue) : 'Compresor de bus apagado (no hace falta)' });
      items.push({ k: 'm.lim', v: d.techoDbtp, on: true, txt: `Limitador de pico verdadero BENZAI, techo ${f1(d.techoDbtp)} dBTP` });
      if (plan.tono) items.push({ k: 'm.eq', v: plan.tono, on: true, txt: 'Tono AInstein: −0,8 dB en 520 Hz (Q 0,8) y +1,1 dB en estante desde 4,7 kHz' });
    }
    let ref = null; if (S.REF) { const rb = S.REF.buf; ref = await medirBuf(rb); const dif = C.compararEspectro(pre.espectro, ref.espectro), e = C.eqHaciaReferencia(dif); if (e.notas.length) items.push({ k: 'm.eq', v: e.eq, on: false, txt: `Acercar el tono a «${S.P.ref?.name}»: ${e.notas.join(', ')} → ${Object.entries(e.eq).filter(([k]) => !/f$|q$/.test(k)).map(([k, v]) => `${{ low: 'graves', mid: '300 Hz', high: 'agudos' }[k]} ${sg(v)} dB`).join(', ')} (opcional)` }); }
    st.master = { dest: destKey, estilo, tono, pre, plan, ref, prop: { id: 'master', titulo: `Máster · ${d.nombre}`, desc: plan.texto, items }, post: null };
    pie(plan.texto);
  } finally { st.ocupado = false; pintar(); }
}
function aplicarMaster(it) {
  const P = S.P;
  if (it.k === 'm.vol') P.masterVol = it.v;
  else if (it.k === 'm.comp') P.masterComp = compDefaults({ ...P.masterComp, ...it.v });
  else if (it.k === 'm.lim') { P.limiter = true; P.ceiling = it.v; }
  else if (it.k === 'm.eq') P.masterEq = eqDefaults({ ...P.masterEq, on: true, ...it.v });
}
// Render del programa completo con la cadena real del master; hasta cuatro ajustes de ganancia (como BENZAI compararDinamica).
async function verificarMaster() {
  const trial = st.prueba;
  if (st.ocupado || !trial || trial.pr !== st.master?.prop || trial.vista !== 'despues') return;
  const current = () => st.prueba === trial && trial.pr === st.master?.prop && trial.vista === 'despues';
  const M = st.master; if (!M) return; const d = C.DESTINOS[M.dest], e = C.ESTILOS[M.estilo];
  st.ocupado = true; pintar();
  try {
    M.verif = null; M.post = null;
    let post, vueltas = 0, paso = null; const hist = [];
    for (; vueltas < 5; vueltas++) {
      pie(`Renderizando el máster completo (${vueltas + 1})…`); await pausa();
      if (!current()) return;
      const out = await S.render0(null, 0, fin());
      if (!current()) return;
      post = await medirBuf(out);
      if (!current()) return;
      M.buf = out;
      hist.push({ vol: S.P.masterVol, integrado: post.integrado, truePeak: post.truePeak, lra: post.lra, p99: post.picoP99, bus: !!S.P.masterComp?.on });
      // Objetivo: el destino o, si se presentó un compromiso, la sonoridad alcanzable del plan. El freno se mide en el
      // render (caída del PLR, PLR mínimo y LRA frente al premáster), no se estima.
      paso = C.siguienteGananciaMaster(hist, M.plan.alcanzable ?? d.lufs, M.pre, M.estilo);
      if (paso.parar || vueltas === 4) break;
      if (paso.quitarBus) {
        // El bus aplastaba la macrodinámica: se apaga, se devuelve la sonoridad que quitaba y se anota en la propuesta.
        const quita = Math.max(0, M.pre.integrado + S.P.masterVol - post.integrado - .3);
        S.P.masterComp = compDefaults({ ...S.P.masterComp, on: false }); S.P.masterVol = Math.round((S.P.masterVol - quita) * 10) / 10;
        const ic = M.prop.items.find(i => i.k === 'm.comp'); if (ic) { ic.v = { on: false }; ic.txt = `Compresor de bus apagado: con él el LRA bajaba de ${f1(M.pre.lra)} a ${f1(post.lra)} LU (más de lo que permite el estilo)`; }
      } else S.P.masterVol = paso.vol;
      S.setMaster();
    }
    M.post = post; const okL = Math.abs(post.integrado - d.lufs) <= .5, okA = Math.abs(post.integrado - (M.plan.alcanzable ?? d.lufs)) <= .5, okT = post.truePeak <= d.techoDbtp + .05, okM = post.mono.estado !== 'revisar';
    M.verif = { okL, okA, okT, okM, vueltas, texto: `${okL ? 'Sonoridad en objetivo' : okA ? 'Sonoridad en el compromiso propuesto' : 'Sonoridad fuera de objetivo'} (${f1(post.integrado)} LUFS para ${f1(d.lufs)}) · pico verdadero ${f1(post.truePeak)} dBTP ${okT ? '≤' : '>'} ${f1(d.techoDbtp)} · LRA ${f1(post.lra)} LU · mono ${okM ? 'sin indicio' : 'revisar en ' + f1(post.mono.inicio) + ' s'}` + ` · PLR ${f1(post.truePeak - post.integrado)} dB (premáster ${f1(M.pre.truePeak - M.pre.integrado)}; el estilo permite bajar hasta ${f1(paso.presupuesto)} dB)` + (!okL && post.integrado < d.lufs ? (paso.parar ? `. El estilo «${e.nombre}» no permite más reducción sin aplastar: puedes aceptar ${f1(post.integrado)} LUFS o elegir otro estilo.` : `. Se agotaron los ${vueltas + 1} renders de verificación sin tocar ningún freno: pulsa «Verificar render» otra vez para seguir ajustando.`) : ''), historial: hist, freno: paso.motivo };
    const it = M.prop.items.find(i => i.k === 'm.vol'); if (it) it.v = S.P.masterVol;
    if (st.prueba?.pr === M.prop) st.prueba.despues = S.snapshot();
    pie(M.verif.texto);
  } catch (error) {
    if (current()) {
      descartar(true);
      M.post = M.verif = M.buf = null;
      pie('No se pudo verificar el máster. Se restauró la mezcla anterior. ' + error.message);
    }
  } finally { st.ocupado = false; pintar(); }
}

// ---------- escucha A/B a igual sonoridad (BENZAI: nivel común = mín(−18, ambos)) ----------
async function prepararEscucha() {
  const M = st.master; if (!M?.post || !M.buf || st.ocupado) return;
  st.ocupado = true; pintar(); pie('Preparando la escucha a igual sonoridad…'); await pausa();
  try { await prepararEscucha2(M); } finally { st.ocupado = false; pintar(); }
}
async function prepararEscucha2(M) {
  const lim = S.P.limiter, vol = S.P.masterVol, comp = S.P.masterComp, eq = S.P.masterEq;
  S.P.limiter = false; S.P.masterVol = 0; S.P.masterComp = st.prueba?.antes.master?.masterComp ?? compDefaults({ ...comp, on: false }); S.P.masterEq = st.prueba?.antes.master?.masterEq ?? eq;
  let antes; try { antes = await S.render0(null, 0, fin()); } finally { S.P.limiter = lim; S.P.masterVol = vol; S.P.masterComp = comp; S.P.masterEq = eq; }
  const comun = Math.min(-18, M.pre.integrado, M.post.integrado), fuentes = { antes: { buf: antes, g: comun - M.pre.integrado }, despues: { buf: M.buf, g: comun - M.post.integrado } };
  if (S.REF && M.ref) fuentes.ref = { buf: S.REF.buf, g: comun - M.ref.integrado };
  st.player = { fuentes, actual: 'despues', mono: false, nodo: null, desde: Math.max(0, (M.post.tFuerte ?? 0) - 5), comun };
  pie(`Escucha igualada a ${f1(comun)} LUFS: alterna ANTES, DESPUÉS${fuentes.ref ? ' y REFERENCIA' : ''} en el mismo punto.`);
}
function sonar(cual) {
  const p = st.player; if (!p) return; const ctx = S.ac, ahora = ctx.currentTime;
  const pos = p.nodo ? (p.desde + (ahora - p.t0)) % p.fuentes[p.actual].buf.duration : p.desde;
  pararPlayer(true); if (S.UI.playing) S.stopPlay();
  p.actual = cual; const f = p.fuentes[cual], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = f.buf; s.loop = true; g.gain.value = db2g(f.g);
  let cad = s.connect(g); if (p.mono) { const m = ctx.createGain(); m.channelCount = 1; m.channelCountMode = 'explicit'; cad = cad.connect(m); }
  cad.connect(ctx.destination); s.start(ahora + .02, Math.min(pos, f.buf.duration - .1)); p.nodo = s; p.desde = pos; p.t0 = ahora + .02; pintar();
}
function pararPlayer(interno) { try { st.zNodo?.stop(); } catch { } st.zNodo = null; const p = st.player; if (p?.nodo) { try { p.nodo.stop(); } catch { } p.nodo = null; } if (!interno && p) pintar(); }

// ---------- diagnóstico del limitador (BENZAI limite-main.js) ----------
function muestrearLimitador() {
  const G = S.G; if (!G || !S.UI.playing) return; const ahora = performance.now(), b = new Float32Array(G.meter.fftSize); G.meter.getFloatTimeDomainData(b);
  let pk = 0; for (const x of b) pk = Math.max(pk, Math.abs(x));
  const last = st.serie.at(-1); if (last && ahora - last.t > 750) st.serie.length = 0;
  st.serie.push({ t: ahora, pico: pk > 0 ? 20 * Math.log10(pk) : -144, gr: Math.max(0, -(G.lim.gr || 0)) }); while (st.serie.length && st.serie[0].t < ahora - 8000) st.serie.shift();
}

// ---------- interfaz ----------
function pintar() {
  if (!dlg?.open) return;
  const p = st.prueba, barra = p ? `<div class="ai-trial"><b>Probando: ${esc(p.pr.titulo)}</b><div><button data-a="alt" class="${p.vista === 'antes' ? 'on' : ''}">${p.vista === 'despues' ? 'Escuchar ANTES' : 'Volver a DESPUÉS'}</button><button data-a="ok" class="primary">Aprobar</button><button data-a="no">Descartar</button></div><small>Estás escuchando ${p.vista === 'despues' ? 'la propuesta' : 'tu mezcla anterior'}. Aprobar deja un paso de Ctrl+Z.</small></div>` : '';
  if (st.tab === 'mezcla') {
    const A = st.analisis;
    body.innerHTML = barra + `<p class="hint">AInstein escucha cada pista antes del fader, reconoce su función (nombre o espectro) y propone. Nada cambia hasta que pulses <b>Probar</b>.</p><button class="wide" data-a="an" ${st.ocupado ? 'disabled' : ''}>${A ? 'Volver a analizar la sesión' : 'Analizar la sesión'}</button>` +
      (A ? `<div class="ai-roles"><div class="sub">FUNCIONES (${A.pistas.length})</div>${A.pistas.map(q => `<label class="row ai-role"><span title="${esc(q.nombre)}">${esc(q.nombre)}</span><select data-papel="${q.id}">${Object.entries(C.PAPELES).map(([k, v]) => `<option value="${k}" ${k === q.papel ? 'selected' : ''}>${v.nombre}</option>`).join('')}</select><small>${q.por === 'nombre' ? 'nombre' : 'espectro'}</small></label>`).join('')}</div>` + st.props.map(tarjeta).join('') : '');
  } else if (st.tab === 'master') {
    const M = st.master;
    body.innerHTML = barra + `<div class="sub">DESTINO</div><label class="row"><span>Entrega</span><select data-m="dest" style="grid-column:2/4">${Object.entries(C.DESTINOS).map(([k, d]) => `<option value="${k}" ${k === (M?.dest ?? 'streaming') ? 'selected' : ''}>${d.nombre} · ${d.lufs} LUFS · ${d.techoDbtp} dBTP</option>`).join('')}</select></label>
      <label class="row"><span>Dinámica</span><select data-m="estilo" style="grid-column:2/4">${Object.entries(C.ESTILOS).map(([k, e]) => `<option value="${k}" ${k === (M?.estilo ?? 'banda') ? 'selected' : ''}>${e.nombre}</option>`).join('')}</select></label>
      <label class="row"><span>Tono AInstein</span><input type="checkbox" data-m="tono" ${M?.tono ? 'checked' : ''} style="justify-self:start"></label>
      <button class="wide" data-a="mprep" ${st.ocupado ? 'disabled' : ''}>Medir la mezcla y proponer el máster</button>` +
      (M ? `<table class="ai-tab"><tr><th></th><th>Premáster</th><th>Máster</th><th>Objetivo</th>${M.ref ? '<th>Referencia</th>' : ''}</tr>${fila('Integrada (LUFS)', M.pre.integrado, M.post?.integrado, C.DESTINOS[M.dest].lufs, M.ref?.integrado)}${fila('Pico verdadero (dBTP)', M.pre.truePeak, M.post?.truePeak, '≤ ' + C.DESTINOS[M.dest].techoDbtp, M.ref?.truePeak)}${fila('LRA (LU)', M.pre.lra, M.post?.lra, C.DESTINOS[M.dest].lraMax ? '≤ ' + C.DESTINOS[M.dest].lraMax : '', M.ref?.lra)}${fila('Correlación', M.pre.correlacion, M.post?.correlacion, '> 0', M.ref?.correlacion, 2)}${fila('Mono (peor ventana dB)', M.pre.mono.db, M.post?.mono.db, '> −6', M.ref?.mono?.db)}</table>
        <div class="ai-spec">${C.BANDAS_TONO.map(([, , n], i) => `<span>${n}<b>${f1(M.post?.espectro[i] ?? M.pre.espectro[i])}</b>${M.ref ? `<i>ref ${f1(M.ref.espectro[i])}</i>` : ''}</span>`).join('')}</div>` + tarjeta(M.prop) +
        (M.verif ? `<p class="ai-ver ${(M.verif.okL || M.verif.okA) && M.verif.okT ? 'ok' : 'warn'}">${esc(M.verif.texto)}</p>` : '') +
        (M.post ? `<div class="sub">ESCUCHA A IGUAL SONORIDAD</div>${st.player ? `<div class="ai-ab">${['antes', 'despues', 'ref'].filter(k => st.player.fuentes[k]).map(k => `<button data-ab="${k}" class="${st.player.actual === k && st.player.nodo ? 'on' : ''}">${{ antes: 'ANTES', despues: 'DESPUÉS', ref: 'REFERENCIA' }[k]}</button>`).join('')}<button data-ab="mono" class="${st.player.mono ? 'on' : ''}">MONO</button><button data-ab="stop">■</button></div><p class="hint">Todo suena a ${f1(st.player.comun)} LUFS: decides por el sonido, no por el volumen.</p>` : '<button class="wide" data-a="abprep">Preparar escucha A/B igualada</button>'}` : '') : '<p class="hint">Elige el destino. AInstein mide el programa completo (LUFS integrados, pico verdadero, LRA, correlación y mono), calcula la ganancia hasta el objetivo y cuánto margen deja el pico más alto, y si no caben ambos te presenta el compromiso antes de tocar la dinámica (criterio BENZAI). Carga una referencia (inspector de sesión) para comparar su tono y escucharla igualada.</p>');
  } else {
    const dg = C.diagnosticarLimitador(st.serie);
    body.innerHTML = `<div class="sub">¿POR QUÉ APRIETA EL LIMITADOR?</div><p class="ai-ver">${esc(dg.texto)}</p><button class="wide" data-a="diag">Leer de nuevo (con la música sonando)</button><div class="sub">FUENTES DEL CRITERIO</div><p class="hint">Clonado de BENZAI AUDIO · estudio-ainstein (11-12-2026): nivel_pista.py, preparar_banda.py, heart-mezclar.py, heart-automatizar.mjs, espacio-voz.js, duo-guitarras.js, limpieza-zumbido.js, mono-archivo.js, sonoridad-archivo.js, criterio-mezcla.js, limite-main.js, pico-archivo-worker.js (compararDinamica), set-master-entrega.py. Adaptado a guitarra y banda en GuitAIr: funciones DI/voz guía/solista, EQ y compresión por función, compresión de bus para banda y escucha A/B dentro del estudio.</p>`;
  }
  cablear();
}
function fila(n, a, b, obj, r, dec = 1) { const f = v => Number.isFinite(v) ? (dec === 2 ? v.toFixed(2).replace('.', ',') : f1(v)) : '—'; return `<tr><td>${n}</td><td>${f(a)}</td><td>${f(b)}</td><td>${obj ?? ''}</td>${r !== undefined ? `<td>${f(r)}</td>` : ''}</tr>`; }
function tarjeta(pr) {
  const enPrueba = st.prueba?.pr === pr, sinCambios = !pr.items.some(i => i.k);
  return `<div class="ai-card ${pr.aprobada ? 'done' : ''} ${enPrueba ? 'trial' : ''}" data-p="${pr.id}"><header><b>${esc(pr.titulo)}</b>${pr.aprobada ? '<small>aprobada</small>' : ''}</header><p>${esc(pr.desc)}</p>
    <ul>${pr.items.map((it, i) => `<li class="${it.info ? 'info' : ''}">${it.k ? `<input type="checkbox" data-i="${i}" ${it.on ? 'checked' : ''}>` : '·'} <span>${esc(it.txt)}${it.resultado ? ' · ' + esc(it.resultado) : ''}</span>${it.k === 'zumbido' ? `<span class="ai-esc"><button data-z="${i}" data-w="o">Original</button><button data-z="${i}" data-w="l">Limpia</button><button data-z="${i}" data-w="r">Ruido retirado</button></span>` : ''}</li>`).join('') || '<li class="info">Nada que proponer.</li>'}</ul>
    ${pr.verificacion ? `<p class="ai-ver ${pr.verificacion.ok ? 'ok' : 'warn'}">${esc(pr.verificacion.texto)}</p>` : ''}
    ${sinCambios || (pr.aprobada && pr.id !== 'master') ? '' : `<div class="ai-btns">${enPrueba ? '' : `<button data-probar="${pr.id}" ${st.ocupado ? 'disabled' : ''}>Probar</button>`}${pr.id === 'master' && enPrueba ? '<button data-a="mver">Verificar render</button>' : ''}</div>`}</div>`;
}
function cablear() {
  const p = st.prueba;
  if (p?.pr.id === 'master') {
    const disable = key => { const b = body.querySelector('[data-a="' + key + '"]'); if (b) b.disabled = true; };
    if (st.ocupado) disable('alt');
    if (st.ocupado || !st.master?.verif) disable('ok');
    if (st.ocupado || p.vista !== 'despues') disable('mver');
    disable('mprep');
  }
  const on = (sel, f) => body.querySelectorAll(sel).forEach(e => e.onclick = ev => f(e, ev));
  on('[data-a="an"]', () => analizar()); on('[data-a="alt"]', () => alternar()); on('[data-a="no"]', () => descartar());
  on('[data-a="ok"]', () => st.prueba?.pr.id === 'master' ? aprobarMaster() : aprobar());
  on('[data-a="mprep"]', () => prepararMaster(body.querySelector('[data-m="dest"]').value, body.querySelector('[data-m="estilo"]').value, body.querySelector('[data-m="tono"]').checked));
  on('[data-a="mver"]', () => verificarMaster()); on('[data-a="abprep"]', () => prepararEscucha()); on('[data-a="diag"]', () => pintar());
  on('[data-probar]', e => { if (e.dataset.probar === 'master') { probarMaster(); } else probar(e.dataset.probar); });
  on('[data-ab]', e => { const k = e.dataset.ab; if (k === 'stop') pararPlayer(); else if (k === 'mono') { st.player.mono = !st.player.mono; if (st.player.nodo) sonar(st.player.actual); else pintar(); } else sonar(k); });
  body.querySelectorAll('[data-papel]').forEach(s => s.onchange = () => { const q = st.analisis.pistas.find(p => p.id === s.dataset.papel); q.papel = s.value; q.manual = true; q.por = 'manual'; proponer(); pintar(); });
  body.querySelectorAll('.ai-card input[type=checkbox][data-i]').forEach(c => c.onchange = () => { const id = c.closest('.ai-card').dataset.p, pr = id === 'master' ? st.master.prop : st.props.find(p => p.id === id); pr.items[+c.dataset.i].on = c.checked; });
  on('[data-z]', e => escucharZumbido(e.closest('.ai-card').dataset.p, +e.dataset.z, e.dataset.w));
}
function probarMaster() {
  const M = st.master; if (!M) return; if (st.prueba) descartar(true);
  const antes = S.snapshot(); for (const it of M.prop.items) if (it.on) aplicarMaster(it); S.setMaster(); S.render();
  st.prueba = { pr: M.prop, antes, despues: S.snapshot(), vista: 'despues' }; M.post = null; M.verif = null;
  pie('Máster en prueba en la cadena del master. Midiendo el programa completo…'); pintar(); verificarMaster();
}
function aprobarMaster() { const p = st.prueba; if (!p || st.ocupado || !st.master?.verif || p.pr !== st.master.prop) return; if (p.vista !== 'despues') S.restore(S.clone(p.despues)); S.pushUndo(p.antes); st.prueba = null; p.pr.aprobada = Date.now(); pararPlayer(true); pie('Máster aprobado y verificado. Exporta con «Sonoridad final: Sin normalizar» para conservarlo tal cual.'); pintar(); }
function escucharZumbido(pid, i, w) {
  const it = st.props.find(p => p.id === pid)?.items[i]; if (!it) return; const ctx = S.ac, b = it.z.buf;
  pararPlayer(true); if (S.UI.playing) S.stopPlay();
  let buf = b;
  if (w !== 'o') { buf = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), o = buf.getChannelData(c); for (let k = 0; k < d.length; k++) { const r = it.z.plan.retirado(k, c); o[k] = w === 'l' ? d[k] - r : r; } } }
  try { st.zNodo?.stop(); } catch { } const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.start(); st.zNodo = s;
  pie({ o: 'Original', l: 'Limpia', r: 'Ruido retirado: si oyes notas del instrumento, descarta la limpieza.' }[w]);
}
