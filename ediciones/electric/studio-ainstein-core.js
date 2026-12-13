// AInstein ingeniero · núcleo sin DOM (se prueba también en Node).
//
// Sabiduría de mezcla y máster clonada del AInstein de BENZAI AUDIO (estudio-ainstein, 11-12-2026) y adaptada a las
// pistas de GuitAIr (guitarra DI y amplificada, bajo, acústica, voz guía, batería importada). Cada función portada
// indica su archivo de origen. Lo que no viene de BENZAI está marcado como «GuitAIr».
//
// Modelo de seguridad (igual que en BENZAI): AInstein PROPONE con el motivo medido, el músico PRUEBA y APRUEBA, y el
// resultado se VERIFICA midiendo de nuevo el programa renderizado. Nada se aplica sin un gesto del usuario.

// ---------- utilidades numéricas ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = v => Math.round(v * 10) / 10;
// Número con coma decimal y signo menos tipográfico, para los textos.
export const fx = v => Number.isFinite(v) ? String(r1(v)).replace('.', ',').replace('-', '−') : '—';
export const dbOf = p => 10 * Math.log10(Math.max(1e-12, p));
// Percentil con interpolación lineal (igual que numpy.percentile por omisión).
export function percentil(valores, p) {
  const v = Float64Array.from(valores).sort(); if (!v.length) return NaN;
  const x = (v.length - 1) * p / 100, i = Math.floor(x), f = x - i;
  return i + 1 < v.length ? v[i] + (v[i + 1] - v[i]) * f : v[i];
}
// FFT compleja radix 2 en el lugar.
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
const hann = n => Float64Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)));
// Amplitud por muestra de una toma (media de energía entre canales; vale también con polaridad opuesta). BENZAI heart-mezclar.py.
export function amplitud(chs) {
  const n = chs[0].length, out = new Float32Array(n);
  if (chs.length === 1) { out.set(chs[0]); return out; }
  for (let i = 0; i < n; i++) { let s = 0; for (const c of chs) s += c[i] * c[i]; out[i] = Math.sqrt(s / chs.length); }
  return out;
}

// ---------- nivel de partida · BENZAI Demo-Parlantes/nivel_pista.py ----------
/** RMS (dB) por ventanas consecutivas y pico de una toma: lo único que necesita el nivel de partida. */
export function ventanasRms(muestras, porVentana) {
  let pico = 0; for (let i = 0; i < muestras.length; i++) { const a = Math.abs(muestras[i]); if (a > pico) pico = a; }
  const n = Math.floor(muestras.length / porVentana), rms = new Float64Array(n);
  for (let w = 0; w < n; w++) { let s = 0; for (let i = w * porVentana, e = i + porVentana; i < e; i++) s += muestras[i] * muestras[i]; rms[w] = 10 * Math.log10(Math.max(1e-12, s / porVentana)); }
  return { rms, pico };
}
/** Propone un fader en dB para una pista medida antes del fader (acepta las muestras o sus ventanas). */
export function balanceDePartida(muestras, objetivoDb, porVentana) {
  const { rms, pico } = muestras.rms ? muestras : ventanasRms(muestras, porVentana);
  if (pico === 0) return { db: -144, criterio: 'silencio digital en todo el pasaje' };
  if (rms.length) {
    const umbral = Math.max(-65, percentil(rms, 95) - 22), activos = [...rms].filter(v => v > umbral);
    if (activos.length >= 5) return { db: r1(clamp(objetivoDb - percentil(activos, 70), -15, 3)), criterio: 'nivel de los pasajes tocados', p70: percentil(activos, 70) };
  }
  // Un golpe aislado también es música. No realzar el fondo para igualar su RMS.
  return { db: r1(Math.min(0, -6 - 20 * Math.log10(pico))), criterio: 'señal breve o débil, sin aumento' };
}

/** Nivel de partida del CONJUNTO (GuitAIr). balanceDePartida (BENZAI) limita cada fader a +3 dB; si una toma llega
 *  grabada muy baja, se queda corta y el balance depende del nivel de grabación (Heart, AlbumDB: bajo −11 dB bajo su
 *  objetivo, eléctricas −9; el bajo acabó 5,6 dB por debajo del máster profesional en 20–120 Hz). Aquí se calcula cuánto
 *  pasaría de +3 dB la que más lo necesita y se bajan TODAS esa cantidad: ninguna pasa de +3 y se conservan las
 *  diferencias entre objetivos. El premáster a −6 dBFS fija después el nivel total. */
export function desplazamientoComun(medidas) {
  const ideales = medidas.filter(b => Number.isFinite(b.p70)).map(b => b.objetivo - b.p70);
  return ideales.length ? r1(Math.max(0, Math.max(...ideales) - 3)) : 0;
}
export function aplicarDesplazamiento(b, objetivo, desplazamiento) {
  if (!(desplazamiento > 0) || !Number.isFinite(b.p70)) return b;
  return { ...b, db: r1(clamp(objetivo - b.p70 - desplazamiento, -15 - desplazamiento, 3)) };
}

/** Voz sobre el arreglo (GuitAIr). pistas: [{voz, rms (dB por ventana de 250 ms antes del fader), fader}].
 *  En las ventanas con voz (a menos de 30 dB de su máximo) compara la energía de la voz con la suma del resto, tras los
 *  faders. Si la voz queda por debajo (cociente < 0 dB), propone subirla lo que falta, hasta 6 dB. Sólo sube.
 *  Medido en AlbumDB: Extraordinary −0,2 dB (sin cambio) y Heart −4,7/−5,2 dB, donde la voz de AInstein quedaba
 *  5–6,5 dB por debajo de la mezcla profesional (voz/resto estimado por NNLS en 150 Hz–8 kHz). El umbral de 0 dB se
 *  eligió con esas dos canciones: falta validarlo con más material. */
export function vozSobreArreglo(pistas) {
  const voces = pistas.filter(p => p.voz), resto = pistas.filter(p => !p.voz);
  if (!voces.length || !resto.length) return { subir: 0, ratio: NaN };
  const n = Math.min(...pistas.map(p => p.rms.length)); if (!n) return { subir: 0, ratio: NaN };
  const V = new Float64Array(n), A = new Float64Array(n);
  for (const p of voces) for (let i = 0; i < n; i++) V[i] += 10 ** ((p.rms[i] + p.fader) / 10);
  for (const p of resto) for (let i = 0; i < n; i++) A[i] += 10 ** ((p.rms[i] + p.fader) / 10);
  let vmax = 0; for (let i = 0; i < n; i++) if (V[i] > vmax) vmax = V[i];
  let sv = 0, sa = 0; for (let i = 0; i < n; i++) if (V[i] > vmax * 1e-3) { sv += V[i]; sa += A[i]; }
  if (!(sv > 0) || !(sa > 0)) return { subir: 0, ratio: NaN };
  const ratio = 10 * Math.log10(sv / sa);
  return { subir: ratio < 0 ? r1(Math.min(6, -ratio)) : 0, ratio: r1(ratio) };
}

// ---------- energía por bandas cada 250 ms · BENZAI heart-mezclar.py / preparar_banda.py ----------
export const BORDES_VOZ = [250, 450, 800, 1400, 2400, 4000, 6400];
export function energiaBandas(chs, hz, salto = Math.round(hz / 4)) {
  const n = 1024, w = hann(n), norm = 2 / (n * w.reduce((a, b) => a + b * b, 0)), bins = BORDES_VOZ.slice(0, -1).map((a, k) => [Math.ceil(a * n / hz), Math.ceil(BORDES_VOZ[k + 1] * n / hz)]);
  const total = chs[0].length, filas = [], re = new Float64Array(n), im = new Float64Array(n);
  for (let j = 0; j < total; j += salto) {
    const largo = Math.max(n, Math.min(salto, total - j)), trozos = Math.floor(largo / n) || 1, acc = new Float64Array(6);
    for (const c of chs) for (let t = 0; t < trozos; t++) {
      for (let i = 0; i < n; i++) { const k = j + t * n + i; re[i] = (k < total && k < j + salto ? c[k] : 0) * w[i]; im[i] = 0; }
      fft(re, im);
      bins.forEach(([a, b], k) => { let s = 0; for (let i = a; i < b; i++) s += re[i] * re[i] + im[i] * im[i]; acc[k] += s * norm; });
    }
    filas.push([...acc].map(v => v / (trozos * chs.length)));
  }
  return filas; // potencia lineal por banda
}

// ---------- espacio para la voz · BENZAI estudio-ainstein/espacio-voz.js (función compartida) ----------
export function espacioVocalEnPasaje(energia, indice, baseVoz, basesApoyo) {
  function medir(tramo) {
    if (!Array.isArray(tramo) || tramo.length !== basesApoyo.length + 1 || !basesApoyo.length ||
      !tramo.every(fila => Array.isArray(fila) && fila.length === 6 && fila.every(Number.isFinite)) ||
      ![baseVoz, ...basesApoyo].every(Number.isFinite)) throw Error('La guía vocal o el balance están incompletos.');
    const vozDb = tramo[0].map(v => v + baseVoz), max = Math.max(...vozDb);
    if (max < -58) return { pausa: true, retiro: 0 };
    const diferencias = [];
    for (let i = 0; i < vozDb.length; i++) {
      if (vozDb[i] < max - 15) continue;
      const potencia = basesApoyo.reduce((s, base, k) => s + 10 ** ((tramo[k + 1][i] + base) / 10), 0) / basesApoyo.length;
      diferencias.push(10 * Math.log10(potencia) - vozDb[i]);
    }
    diferencias.sort((a, b) => b - a);
    const segunda = diferencias[1] ?? -Infinity;
    return { pausa: false, retiro: segunda >= 0 ? 1.5 : segunda >= -3 ? 1 : segunda >= -5 ? .5 : 0 };
  }
  const conservar = motivo => ({ id: 'apoyo_base', objetivo: [0], motivo, guiaVocal: true });
  const ahora = medir(energia[indice]);
  // Dos de las tres últimas ventanas de 250 ms deben sostener el gesto.
  const historial = [ahora, ...energia.slice(Math.max(0, indice - 2), indice).map(medir)];
  if (ahora.pausa && historial.filter(v => v.pausa).length >= 2) return conservar('La voz está en pausa. Devuelvo las guitarras a su balance.');
  const retiros = historial.map(v => v.retiro).sort((a, b) => b - a), retiro = retiros[1] ?? 0;
  if (!retiro) return conservar('La voz tiene espacio o el cruce fue breve. Mantengo el balance de las guitarras.');
  return { id: 'apoyo_voz_' + retiro, objetivo: [-retiro], guiaVocal: true, motivo: 'La voz y las guitarras coinciden de forma sostenida en al menos dos bandas. Retiro ' + String(retiro).replace('.', ',') + ' dB de las guitarras durante la frase.' };
}
// Secuencia de gestos · BENZAI tmp/heart-automatizar.mjs (el gesto entra después de la ventana analizada, con 1 s de separación).
export function planEspacioVoz(energiaDb, apoyos) {
  let nivel = 0, ultimo = -4; const eventos = [{ i: 0, db: 0 }], bases = Array(apoyos).fill(0);
  for (let i = 0; i < energiaDb.length; i++) {
    const objetivo = espacioVocalEnPasaje(energiaDb, i, 0, bases).objetivo[0];
    if (objetivo === nivel || i - ultimo < 4) continue;
    eventos.push({ i: i + 1, db: objetivo }); ultimo = i; nivel = objetivo;
  }
  return eventos;
}

// ---------- dúo de guitarras · BENZAI estudio-ainstein/duo-guitarras.js (entrada mono a 12 kHz) ----------
function perfilDuo(audio) {
  const lecturas = [];
  for (let i = 0; i + 600 <= audio.length; i += 960) {
    let energia = 0; for (let j = 0; j < 400; j++) energia += audio[i + j] ** 2;
    let suma = 0, minimo = 1;
    for (let lag = 1; lag <= 150; lag++) {
      let diferencia = 0; for (let j = 0; j < 400; j++) diferencia += (audio[i + j] - audio[i + j + lag]) ** 2;
      suma += diferencia; if (lag >= 12 && suma > 0) minimo = Math.min(minimo, diferencia * lag / suma);
    }
    lecturas.push({ nivel: Math.sqrt(energia / 400), claridad: 1 - minimo });
  }
  const niveles = lecturas.map(x => x.nivel).sort((a, b) => a - b);
  const umbral = Math.max(0.0001, (niveles[Math.floor(.9 * niveles.length)] ?? 0) * .12);
  return lecturas.map(x => x.nivel >= umbral ? x.claridad : null);
}
export function leerDuo(uno, dos) {
  if (uno.length !== dos.length || uno.length < 48000) throw Error('Necesito dos tomas mono sincronizadas, de igual duración y al menos cuatro segundos.');
  const a = perfilDuo(uno), b = perfilDuo(dos), pasajes = [];
  for (let i = 0; i < a.length; i += 25) {
    const votos = []; for (let j = i; j < Math.min(i + 25, a.length); j++) if (a[j] !== null && b[j] !== null) votos.push(a[j] - b[j]);
    const media = votos.reduce((s, v) => s + v, 0) / Math.max(1, votos.length);
    const acuerdo = votos.filter(v => Math.sign(v) === Math.sign(media)).length / Math.max(1, votos.length);
    const pista = votos.length >= 10 && Math.abs(media) >= .10 && acuerdo >= .7 ? (media > 0 ? 1 : 2) : null;
    const inicio = i * .08, primerFrame = i * 960, fin = Math.min(primerFrame + 24000, uno.length);
    const niveles = [uno, dos].map(audio => { let e = 0; for (let k = primerFrame; k < fin; k++) e += audio[k] * audio[k]; return 10 * Math.log10(Math.max(1e-12, e / (fin - primerFrame))); });
    const faders = [0, 0];
    if (pista) { const lider = pista - 1, apoyo = 1 - lider, diferencia = niveles[apoyo] - niveles[lider]; if (Math.min(...niveles) > -55 && diferencia > -6) faders[apoyo] = -Math.min(1.5, Math.round((diferencia + 6) * 2) / 4); }
    pasajes.push({ inicio, pista, faders });
  }
  const firmes = pasajes.filter(v => v.pista !== null), unidades = firmes.filter(v => v.pista === 1).length, mayoria = Math.max(unidades, firmes.length - unidades);
  const pista = firmes.length >= 2 && firmes.length >= .4 * pasajes.length && mayoria >= .85 * firmes.length ? (unidades === mayoria ? 1 : 2) : null;
  return { pista, pasajes };
}
// Remuestreo a 12 kHz para leerDuo (GuitAIr: paso bajo de 4 polos a 5 kHz + interpolación lineal).
export function a12k(x, hz) {
  if (hz === 12000) return Float32Array.from(x);
  const k = Math.tan(Math.PI * 5000 / hz), q = [.5412, 1.3066], y = Float64Array.from(x);
  for (const Q of q) { const den = 1 + k / Q + k * k, b0 = k * k / den, a1 = 2 * (k * k - 1) / den, a2 = (1 - k / Q + k * k) / den; let z1 = 0, z2 = 0; for (let i = 0; i < y.length; i++) { const v = b0 * y[i] + z1; z1 = 2 * b0 * y[i] - a1 * v + z2; z2 = b0 * y[i] - a2 * v; y[i] = v; } }
  const n = Math.floor(y.length * 12000 / hz), out = new Float32Array(n), r = hz / 12000;
  for (let i = 0; i < n; i++) { const p = i * r, j = Math.floor(p), f = p - j; out[i] = y[j] + ((y[j + 1] ?? y[j]) - y[j]) * f; }
  return out;
}

// ---------- zumbido de red · BENZAI estudio-ainstein/limpieza-zumbido.js (sobre canales en memoria) ----------
// La referencia es un segundo en que nadie toca. Sólo se estima la parte periódica que mantiene fase y nivel en sus cinco ventanas.
export function planZumbido(chs, hz, segundo, progreso = () => { }) {
  const canales = chs.length, frames = chs[0].length, inicio = Math.round(segundo * hz);
  if (!Number.isFinite(segundo) || segundo < 0 || inicio + hz > frames) throw Error('Elige un segundo completo donde sólo suene el ruido.');
  const valor = (i, c) => chs[c][i];
  let energia = 0; for (let i = 0; i < hz; i++) for (let c = 0; c < canales; c++) energia += valor(inicio + i, c) ** 2 / hz;
  const familias = [];
  for (const frecuencia of [50, 60]) {
    const tonos = [];
    for (let h = 1; h <= 3; h++) {
      const omega = 2 * Math.PI * h * frecuencia / hz;
      for (let c = 0; c < canales; c++) {
        let cos = 0, sen = 0, pot = 0;
        for (let j = 0; j < 5; j++) {
          const ini = Math.round(j * hz / 5), fin = Math.round((j + 1) * hz / 5); let a = 0, b = 0;
          for (let i = ini; i < fin; i++) { const x = valor(inicio + i, c), fase = omega * ((inicio + i) % hz); a += x * Math.cos(fase); b += x * Math.sin(fase); }
          a *= 2 / (fin - ini); b *= 2 / (fin - ini); cos += a / 5; sen += b / 5; pot += (a * a + b * b) / 5;
        }
        const media = cos * cos + sen * sen;
        if (media > 2e-9 && media > .96 * pot) tonos.push({ h, c, cos, sen, potencia: media / 2 });
      }
    }
    if (tonos.some(t => t.h === 1)) familias.push({ frecuencia, tonos, potencia: tonos.reduce((s, t) => s + t.potencia, 0) });
  }
  familias.sort((a, b) => b.potencia - a.potencia);
  const familia = familias[0];
  if (!familia || familia.potencia < energia * .55 || familias[1]?.potencia > familia.potencia * .25)
    throw Error('En ese segundo no encontré un zumbido estable y dominante de 50 o 60 Hz. Elige otra pausa.');
  const tablas = Array.from({ length: canales }, () => new Float64Array(hz)), cuadratura = tablas.map(() => new Float64Array(hz));
  for (const { c, cos, sen, h, potencia } of familia.tonos) {
    if (potencia < familia.potencia * .0001) continue;
    for (let i = 0; i < hz; i++) { const fase = 2 * Math.PI * familia.frecuencia * h * i / hz, x = Math.cos(fase), y = Math.sin(fase); tablas[c][i] += cos * x + sen * y; cuadratura[c][i] += cos * y - sen * x; }
  }
  const paso = Math.round(hz / 2), bloques = Math.ceil(frames / paso), pesos = tablas.map(() => new Float32Array(bloques));
  for (let k = 0; k < bloques; k++) {
    const base = k * paso, n = Math.min(paso, frames - base);
    for (let c = 0; c < canales; c++) {
      let alineado = 0, lateral = 0, pot = 0;
      for (let i = 0; i < n; i++) { const j = (base + i) % hz, x = valor(base + i, c), t = tablas[c][j]; alineado += x * t; lateral += x * cuadratura[c][j]; pot += t * t; }
      if (pot > 1e-12 && n >= hz * .08 && alineado / pot > .45 && Math.abs(lateral / pot) < .7) pesos[c][k] = Math.min(1, alineado / pot);
    }
    progreso((k + 1) / bloques);
  }
  const rampa = Math.max(1, Math.round(hz * .015));
  function retirado(frame, c) {
    const k = Math.floor(frame / paso), i = frame - k * paso, n = Math.min(paso, frames - k * paso), peso = pesos[c][k];
    let nivel = peso;
    if (i < rampa && k > 0) nivel = Math.min(nivel, pesos[c][k - 1] + (peso - pesos[c][k - 1]) * i / rampa);
    if (n - 1 - i < rampa && k + 1 < bloques) nivel = Math.min(nivel, pesos[c][k + 1] + (peso - pesos[c][k + 1]) * (n - 1 - i) / rampa);
    return tablas[c][frame % hz] * nivel;
  }
  return { frecuencia: familia.frecuencia, retirado, cobertura: pesos.map(p => p.filter(v => v > 0).length / bloques) };
}
// GuitAIr: BENZAI pide al operador que elija el segundo; aquí se propone el segundo más silencioso con señal (el usuario puede cambiarlo).
export function segundoSilencioso(chs, hz) {
  const n = chs[0].length, paso = Math.round(hz / 4); let mejor = null;
  for (let a = 0; a + hz <= n; a += paso) { let s = 0; for (const c of chs) for (let i = a; i < a + hz; i += 4) s += c[i] * c[i]; const db = dbOf(s / (hz / 4) / chs.length); if (db > -100 && (!mejor || db < mejor.db)) mejor = { segundo: a / hz, db }; }
  return mejor;
}

// ---------- compatibilidad mono · BENZAI estudio-ainstein/mono-archivo.js ----------
// Energía mono respecto de la media de energía de L y R. En dual mono son 0 dB; con señal en un solo lado −3,01 dB.
export function pasoBajo(corte, hz) {
  const k = Math.tan(Math.PI * corte / hz), den = 1 + Math.SQRT2 * k + k * k, b = k * k / den, a1 = 2 * (k * k - 1) / den, a2 = (1 - Math.SQRT2 * k + k * k) / den;
  let z1 = 0, z2 = 0; return x => { const y = b * x + z1; z1 = 2 * b * x - a1 * y + z2; z2 = b * x - a2 * y; return y; };
}
export function analizadorMono(hz) {
  const bajos = [pasoBajo(180, hz), pasoBajo(180, hz)], ancho = Math.round(hz * .5), ventanas = [];
  let inicio = 0, n = 0, maxEnergia = 0, est = 0, mono = 0, grave = 0, graveMono = 0;
  function cerrar() {
    if (n >= hz * .1) { const potencia = est / n; maxEnergia = Math.max(maxEnergia, potencia); ventanas.push({ inicio: inicio / hz, duracion: n / hz, potencia, est, mono, grave, graveMono }); }
    inicio += n; n = 0; est = mono = grave = graveMono = 0;
  }
  return {
    muestra(l, r) { const a = bajos[0](l), b = bajos[1](r); est += (l * l + r * r) * .5; mono += ((l + r) * .5) ** 2; grave += (a * a + b * b) * .5; graveMono += ((a + b) * .5) ** 2; if (++n === ancho) cerrar(); },
    terminar() {
      cerrar(); let peor = null;
      for (const v of ventanas) {
        if (v.potencia < Math.max(1e-6, maxEnergia * .001)) continue;
        const candidatos = [['mezcla', v.est, v.mono]]; if (v.grave >= v.est * .05) candidatos.push(['graves', v.grave, v.graveMono]);
        for (const [zona, e, m] of candidatos) { const cociente = m / e; if (!peor || cociente < peor.cociente - 1e-10 || (Math.abs(cociente - peor.cociente) <= 1e-10 && v.potencia > peor.potencia)) peor = { zona, inicio: v.inicio, duracion: v.duracion, cociente, potencia: v.potencia }; }
      }
      if (!peor) return { estado: 'insuficiente' };
      const db = peor.cociente > 0 ? 10 * Math.log10(peor.cociente) : null;
      return { estado: db === null || db <= -6 ? 'revisar' : 'sin_indicio', db, zona: peor.zona, inicio: peor.inicio, duracion: peor.duracion };
    },
  };
}

// ---------- entrega · BENZAI estudio-ainstein/criterio-mezcla.js ----------
/** Estimación de ganancia lineal para una entrega con referencia explícita. Hay que medir de nuevo el programa renderizado. */
export function evaluarEntrega(medida, destino) {
  if (!destino || ![destino.lufs, destino.techoDbtp].every(Number.isFinite)) return { estado: 'definir_destino' };
  if (!medida?.programaCompleto || ![medida.integradoLufs, medida.truePeakDbtp].every(Number.isFinite) || medida.integradoLufs <= -70) return { estado: 'medir_programa' };
  const necesaria = destino.lufs - medida.integradoLufs, margen = destino.techoDbtp - medida.truePeakDbtp, gananciaDb = Math.min(necesaria, margen);
  return { estado: necesaria > margen + 0.01 ? 'revisar_dinamica' : 'comprobar_entrega', gananciaDb, necesaria, margen, integradoEstimado: medida.integradoLufs + gananciaDb, picoEstimado: medida.truePeakDbtp + gananciaDb };
}
/** Diagnóstico de MAIN durante la escucha · BENZAI estudio-ainstein/criterio-mezcla.js (evaluarEscucha). */
export function evaluarEscucha(picos) {
  if (picos.length < 5) return { estado: 'faltan_medidas' };
  const pico = Math.max(...picos); if (pico <= -95) return { estado: 'sin_senal', pico }; if (pico >= -0.5) return { estado: 'revisar_pico', pico }; return { estado: 'medido', pico };
}
// ---------- limitador del master · BENZAI estudio-ainstein/limite-main.js (sobre el limitador TP del estudio) ----------
export function diagnosticarLimitador(serie) {
  const ultimo = serie.at(-1);
  if (!ultimo || serie.length < 12 || ultimo.t - serie[0].t < 3000) return { tipo: 'faltan', texto: 'Necesito al menos tres segundos de medidores actuales del master. Vuelve a preguntar con el pasaje sonando.' };
  const fuerte = serie.filter(x => x.gr >= 3).length / serie.length, pico = Math.max(...serie.map(x => x.pico)), maxGr = Math.max(...serie.map(x => x.gr)), segundos = (ultimo.t - serie[0].t) / 1000;
  let tipo, detalle;
  if (pico < -95) { tipo = 'silencio'; detalle = 'El master está en silencio durante la ventana medida.'; }
  else if (pico >= 0) { tipo = 'techo'; detalle = 'El medidor llegó a 0 dBFS. Revisa el margen y el punto donde aumenta el nivel.'; }
  else if (fuerte >= 0.6) { tipo = 'sostenida'; detalle = 'La reducción es sostenida. Compara este pasaje con una copia con más margen, igualada de volumen.'; }
  else if (maxGr >= 3 && fuerte < 0.15) { tipo = 'aislada'; detalle = 'La reducción fuerte fue breve. Escucha el ataque que la provocó antes de cambiar la dinámica del conjunto.'; }
  else if (maxGr >= 3) { tipo = 'intermitente'; detalle = 'El limitador trabaja en varios momentos. Revisa qué instrumentos coinciden en los acentos.'; }
  else { tipo = 'leve'; detalle = 'La reducción se mantuvo por debajo de 3 dB en este pasaje.'; }
  return { tipo, segundos, pico, maxGr, fraccion: fuerte, texto: `Master en los últimos ${segundos.toFixed(1)} s. Pico medido ${pico.toFixed(1)} dBFS. Reducción máxima ${maxGr.toFixed(1)} dB. En ${Math.round(fuerte * 100)} % de las lecturas redujo al menos 3 dB. ${detalle}` };
}

// ---------- sonoridad de archivo · BENZAI estudio-ainstein/sonoridad-archivo.js (BS.1770) + LRA EBU 3342 (GuitAIr) ----------
function coeficientesK(hz) {
  function etapa(f, q, alto) { const k = Math.tan(Math.PI * f / hz), k2 = k * k, den = 1 + k / q + k2, vh = 10 ** (3.999843853973347 / 20), vb = vh ** 0.4996667741545416; const b = alto ? [(vh + vb * k / q + k2) / den, 2 * (k2 - vh) / den, (vh - vb * k / q + k2) / den] : [1, -2, 1]; return [...b, 2 * (k2 - 1) / den, (1 - k / q + k2) / den]; }
  return [etapa(1681.974450955533, .7071752369554196, true), etapa(38.13547087602444, .5003270373238773, false)];
}
function filtroBq([b0, b1, b2, a1, a2]) { let z1 = 0, z2 = 0; return x => { const y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y; }; }
/** Mide un programa completo: integrada, LRA, pico verdadero 4×, correlación, mono (BENZAI) y balance espectral. */
export function medirPrograma(chs, hz) {
  const n = chs[0].length, C = Math.min(2, chs.length), coef = coeficientesK(hz), pasoF = Math.round(hz / 10), pasos = [];
  const f = Array.from({ length: C }, () => coef.map(filtroBq));
  let e = 0, k = 0, pl = 0; const planos = [];
  for (let i = 0; i < n; i++) { for (let c = 0; c < C; c++) { const x = chs[c][i], y = f[c][1](f[c][0](x)); e += y * y * (C === 1 ? 2 : 1); pl += x * x / C; } if (++k === pasoF) { pasos.push(e / k); planos.push(pl / k); e = 0; k = 0; pl = 0; } }
  // Nivel RMS (sin ponderar) de los pasajes fuertes: percentil 90 de ventanas de 400 ms; sirve para el umbral del compresor de bus.
  const rms400 = []; for (let i = 3; i < planos.length; i++) rms400.push(dbOf((planos[i] + planos[i - 1] + planos[i - 2] + planos[i - 3]) / 4));
  const p90 = rms400.length ? percentil(rms400.filter(v => v > -70), 90) : NaN;
  const L = p => -0.691 + 10 * Math.log10(p), bloques = [], cortos = [];
  for (let i = 3; i < pasos.length; i++) bloques.push((pasos[i] + pasos[i - 1] + pasos[i - 2] + pasos[i - 3]) / 4);
  for (let i = 29; i < pasos.length; i++) { let s = 0; for (let j = i - 29; j <= i; j++) s += pasos[j]; cortos.push(s / 30); }
  const media = v => v.reduce((a, b) => a + b, 0) / v.length;
  const act = bloques.filter(p => L(p) > -70); let I = -Infinity;
  if (act.length) { const rel = L(media(act)) - 10, g = act.filter(p => L(p) > rel); if (g.length) I = L(media(g)); }
  let lra = NaN; const sa = cortos.filter(p => L(p) > -70);
  if (sa.length > 2) { const rel = L(media(sa)) - 20, v = sa.filter(p => L(p) > rel).map(L).sort((a, b) => a - b); if (v.length > 2) lra = percentil(v, 95) - percentil(v, 10); }
  let maxS = -Infinity, tFuerte = 0; cortos.forEach((p, i) => { const v = L(p); if (v > maxS) { maxS = v; tFuerte = i / 10; } });
  // pico verdadero 4× (núcleo de BENZAI pico-archivo-worker.js: sinc con ventana Blackman, radio 16)
  const radio = 16, fases = [.25, .5, .75].map(fr => { const t = Array.from({ length: 2 * radio }, (_, i) => { const x = i - radio + 1 - fr, ang = Math.PI * x / radio; return Math.sin(Math.PI * x) / (Math.PI * x) * (.42 + .5 * Math.cos(ang) + .08 * Math.cos(2 * ang)); }); const s = t.reduce((a, b) => a + b, 0); return t.map(v => v / s); });
  let tp = 0, sp = 0;
  for (const d of chs.slice(0, C)) for (let i = 0; i < n; i++) {
    const a = Math.abs(d[i]); if (a > sp) sp = a; if (a > tp) tp = a;
    if (a > tp * .6 && i >= radio && i + radio < n) for (const t of fases) { let v = 0; for (let j = 0; j < 2 * radio; j++) v += d[i - radio + 1 + j] * t[j]; v = Math.abs(v); if (v > tp) tp = v; }
  }
  // Pico robusto (GuitAIr): P99 de los picos de muestra por bloque de 100 ms. Unos pocos golpes aislados fijan el pico
  // máximo (Extraordinary: 22 bloques de 1170 a menos de 3 dB del máximo; el máster profesional, 642) y el limitador los
  // retira sin coste audible: el presupuesto de dinámica del máster se mide con este pico, no con el máximo.
  const bp = new Float64Array(Math.max(1, Math.ceil(n / pasoF)));
  for (const d of chs.slice(0, C)) for (let i = 0; i < n; i++) { const a = Math.abs(d[i]), b = (i / pasoF) | 0; if (a > bp[b]) bp[b] = a; }
  const bpDb = Array.from(bp).filter(v => v > 1e-5).map(v => 20 * Math.log10(v)), picoP99 = bpDb.length ? percentil(bpDb, 99) : -Infinity;
  // correlación y mono (BENZAI)
  let corr = 1, monoDb = 0, mono = { estado: 'un_canal' };
  if (C === 2) { const [l, r] = chs; let ll = 0, rr = 0, lr = 0, m = 0; const am = analizadorMono(hz); for (let i = 0; i < n; i++) { ll += l[i] * l[i]; rr += r[i] * r[i]; lr += l[i] * r[i]; m += ((l[i] + r[i]) * .5) ** 2; am.muestra(l[i], r[i]); } corr = ll > 0 && rr > 0 ? lr / Math.sqrt(ll * rr) : 1; monoDb = 10 * Math.log10(Math.max(1e-12, m) / Math.max(1e-12, (ll + rr) / 2)); mono = am.terminar(); }
  return { integrado: I, lra, p90, maxCorto: maxS, tFuerte, truePeak: tp > 0 ? 20 * Math.log10(tp) : -Infinity, picoP99, picoMuestra: sp > 0 ? 20 * Math.log10(sp) : -Infinity, correlacion: corr, monoDb, mono, espectro: balanceEspectral(chs, hz), duracion: n / hz };
}
// Balance espectral en 5 bandas (dB relativos a la energía 20 Hz–16 kHz de la suma mono). GuitAIr; mismas bandas del informe.
export const BANDAS_TONO = [[20, 120, 'graves'], [120, 500, 'medios graves'], [500, 2000, 'medios'], [2000, 6000, 'presencia'], [6000, 16000, 'brillo']];
export function balanceEspectral(chs, hz) {
  const N = 8192, w = hann(N), re = new Float64Array(N), im = new Float64Array(N), acc = new Float64Array(N / 2 + 1), n = chs[0].length;
  const salto = Math.max(N, Math.floor(n / 400 / N) * N || N);
  for (let i = 0; i + N <= n; i += salto) { for (let j = 0; j < N; j++) { let s = 0; for (const c of chs) s += c[i + j]; re[j] = s / chs.length * w[j]; im[j] = 0; } fft(re, im); for (let j = 0; j <= N / 2; j++) acc[j] += re[j] * re[j] + im[j] * im[j]; }
  const bin = f => Math.round(f * N / hz), tot = acc.slice(bin(20), bin(16000)).reduce((a, b) => a + b, 0) || 1e-30;
  return BANDAS_TONO.map(([a, b]) => r1(dbOf(acc.slice(bin(a), bin(b)).reduce((x, y) => x + y, 0) / tot)));
}
// Rasgos de una toma para reconocer su función cuando el nombre no basta (GuitAIr).
export function rasgos(chs, hz) {
  const esp = balanceEspectral(chs, hz), amp = amplitud(chs), n = amp.length, v = Math.round(hz * .05), rms = [];
  let pico = 0; for (let i = 0; i < n; i++) if (amp[i] > pico) pico = amp[i];
  for (let a = 0; a + v <= n; a += v) { let s = 0; for (let i = a; i < a + v; i++) s += amp[i] * amp[i]; rms.push(dbOf(s / v)); }
  const activos = rms.filter(x => x > Math.max(-70, percentil(rms, 95) - 30));
  const p95 = percentil(activos, 95), p50 = percentil(activos, 50), picoDb = pico > 0 ? 20 * Math.log10(pico) : -Infinity;
  let corr = 1; if (chs.length > 1) { let ll = 0, rr = 0, lr = 0; for (let i = 0; i < n; i++) { ll += chs[0][i] ** 2; rr += chs[1][i] ** 2; lr += chs[0][i] * chs[1][i]; } corr = ll && rr ? lr / Math.sqrt(ll * rr) : 1; }
  return { espectro: esp, picoDb, p95, p50, cresta: picoDb - p50, actividad: activos.length / Math.max(1, rms.length), estereo: chs.length > 1 && corr < .985, correlacion: corr };
}

// ---------- funciones de la mezcla ----------
// Objetivo de partida (percentil 70 del RMS de los pasajes tocados, dBFS) y panorama. Valores de BENZAI:
//   preparar_banda.py (Extraordinary, banda): bombo −24, caja −25, aéreos −28, bajo −23, guitarras L/R −24, voz −23.
//   heart-mezclar.py (acústica con cuerdas): voz −22, bajo −24, acústicas L/R −25 (±0,75), eléctricas L/R −27 (±0,8),
//   solo acústico −23, cello −26, viola −27, violines −26/−27.
// Lo marcado GuitAIr se agrega para las tomas que graba el estudio (DI, voz guía, pista única de guitarra, batería en estéreo).
export const PAPELES = {
  voz: { nombre: 'Voz principal', objetivo: -23, pan: 0, hp: 90, hpSlope: 1, comp: { ratio: 3, att: 8, rel: 120, rms: true }, rev: .14, dly: .06, origen: 'BENZAI' },
  guia: { nombre: 'Voz guía', objetivo: -25, pan: 0, hp: 110, hpSlope: 1, comp: { ratio: 3, att: 8, rel: 120, rms: true }, rev: .08, dly: 0, origen: 'GuitAIr' },
  coros: { nombre: 'Coros', objetivo: -27, pan: 0, hp: 120, hpSlope: 1, comp: { ratio: 3, att: 10, rel: 150, rms: true }, rev: .18, dly: 0, origen: 'GuitAIr' },
  bajo: { nombre: 'Bajo', objetivo: -23, pan: 0, hp: 35, hpSlope: 0, comp: { ratio: 4, att: 20, rel: 160, rms: true }, rev: 0, dly: 0, origen: 'BENZAI' },
  bombo: { nombre: 'Bombo', objetivo: -24, pan: 0, hp: 30, hpSlope: 0, rev: 0, dly: 0, origen: 'BENZAI' },
  caja: { nombre: 'Caja', objetivo: -25, pan: 0, hp: 80, hpSlope: 0, rev: .1, dly: 0, origen: 'BENZAI' },
  aereos: { nombre: 'Aéreos', objetivo: -28, pan: 0, hp: 150, hpSlope: 1, rev: .04, dly: 0, origen: 'BENZAI' },
  toms: { nombre: 'Toms', objetivo: -28, pan: 0, hp: 60, hpSlope: 0, rev: .08, dly: 0, origen: 'GuitAIr' },
  bateria: { nombre: 'Batería (estéreo)', objetivo: -21, pan: 0, hp: 30, hpSlope: 0, rev: .04, dly: 0, origen: 'GuitAIr' },
  electrica: { nombre: 'Guitarra eléctrica', objetivo: -24, objetivoSola: -22, par: .8, pan: 0, hp: 90, hpSlope: 1, comp: { ratio: 3, att: 15, rel: 150 }, rev: .05, dly: 0, origen: 'BENZAI' },
  solista: { nombre: 'Guitarra solista', objetivo: -23, pan: 0, hp: 100, hpSlope: 1, comp: { ratio: 2.5, att: 20, rel: 180 }, rev: .12, dly: .16, origen: 'BENZAI' },
  acustica: { nombre: 'Guitarra acústica', objetivo: -25, objetivoSola: -23, par: .75, pan: 0, hp: 80, hpSlope: 1, comp: { ratio: 2.5, att: 12, rel: 150, rms: true }, rev: .1, dly: 0, origen: 'BENZAI' },
  di: { nombre: 'Guitarra DI', objetivo: -24, objetivoSola: -22, pan: 0, hp: 90, hpSlope: 1, comp: { ratio: 3, att: 15, rel: 150 }, rev: .05, dly: 0, origen: 'GuitAIr' },
  teclado: { nombre: 'Teclado / piano', objetivo: -26, pan: 0, hp: 60, hpSlope: 0, comp: { ratio: 2, att: 20, rel: 200, rms: true }, rev: .12, dly: 0, origen: 'GuitAIr' },
  cuerdas: { nombre: 'Cuerdas', objetivo: -26, pan: 0, hp: 60, hpSlope: 0, rev: .16, dly: 0, origen: 'BENZAI' },
  otro: { nombre: 'Otra fuente', objetivo: -25, pan: 0, hp: 40, hpSlope: 0, rev: .06, dly: 0, origen: 'GuitAIr' },
};
const sinAcentos = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function ladoDe(nombre) { const q = sinAcentos(nombre).trim(); if (/(?:[ _\-(]|^)(l|izq|izquierda|left)\)?$/.test(q)) return -1; if (/(?:[ _\-(]|^)(r|der|derecha|right)\)?$/.test(q)) return 1; return 0; }
/** Papel por el nombre (patrones de BENZAI plano-musical.js ampliados para GuitAIr) y, si no basta, por sus rasgos. */
export function inferirPapel(nombre, r) {
  // «vox_lead», «guitar-acoustic.l», «Drums_OH» (exportaciones multipista habituales): _ - . cuentan como espacio;
  // sin esto \b no separa «vox» de «_lead» y la pista caía en «otro» (GuitAIr, evaluación con AlbumDB).
  const q = sinAcentos(nombre).replace(/[_.\-]+/g, ' ');
  const reglas = [
    ['guia', /\b(voz guia|guia|scratch|guide)\b/], ['coros', /\b(coros?|backing|bgv|armonias?)\b/],
    ['voz', /\b(voz|vocal|vocals|vox|cantante|lead vox|lead vocal)\b/],
    ['bombo', /\b(bombo|kick|bass ?drum|bd)\b/], ['caja', /\b(caja|snare|redoblante|sd)\b/], ['toms', /\b(toms?|floor)\b/],
    ['aereos', /\b(aereos?|overheads?|oh|platos|cymbals?|room|hats?|hi-?hat)\b/], ['bateria', /\b(bateria|drums?|kit|percusion|loop de bateria)\b/],
    ['bajo', /\b(bajo|bass|baixo)\b/],
    ['di', /(\bdi\b|directa|direct ?input|directinput)/], ['acustica', /\b(acustica|acoustic|nylon|folk)\b/],
    ['solista', /\b(solista|solo|punteo|lead guitar|lead gtr|melodia)\b/],
    ['electrica', /\b(guitarras?|guitar|gtr|electrica|electric|riff|ritmica|rhythm|amp|micamp|crunch|pedalera)\b/],
    ['teclado', /\b(piano|teclado|teclas|keys|synth|pad|organo|organ|rhodes)\b/], ['cuerdas', /\b(violin|viola|cello|chelo|cuerdas|strings)\b/],
  ];
  for (const [papel, re] of reglas) if (re.test(q)) return { papel, por: 'nombre' };
  if (!r) return { papel: 'otro', por: 'sin datos' };
  const [g, mg, m, p, b] = r.espectro;
  if (g > -3 && r.cresta > 14) return { papel: 'bombo', por: 'rasgos' };
  if (g > -4) return { papel: 'bajo', por: 'rasgos' };
  if (r.estereo && b > -16 && r.cresta > 14) return { papel: 'bateria', por: 'rasgos' };
  if (r.cresta < 11 && mg > -6) return { papel: 'electrica', por: 'rasgos' };
  return { papel: 'otro', por: 'rasgos' };
}
/** Panorama de una pista (BENZAI heart-mezclar.py + GuitAIr). grupo: pistas del mismo papel [{nombre, lado}].
 *  Pares L/R (±0,8 eléctricas, ±0,75 acústicas): las que traen lado en el nombre van a su lado; si el grupo ya tiene
 *  lados explícitos, la que no lo trae (p. ej. «guitar_acoustic_solo») va al centro como el «Solo acústico» de BENZAI
 *  (antes caía al lado izquierdo del par). Cuerdas: disposición de BENZAI en Heart (violín 1 −0,35, violín 2 −0,15,
 *  viola +0,1, cello +0,25), antes todas al centro. */
export function panoramaDe(papel, p, grupo = [p], hayVoz = false) {
  const R = PAPELES[papel] ?? PAPELES.otro, q = sinAcentos(p.nombre).replace(/[_.\-]+/g, ' ');
  if (papel === 'cuerdas') {
    if (grupo.length < 2) return { pan: 0 };
    for (const [re, v] of [[/\b(violin|violines)\s*(1|i|primero)\b/, -.35], [/\b(violin|violines)\s*(2|ii|segundo)\b/, -.15], [/\bviola\b/, .1], [/\b(cello|chelo|violonchelo)\b/, .25], [/\b(contrabajo|double bass|contrabass)\b/, .35], [/\bviolin/, -.25]]) if (re.test(q)) return { pan: v, motivo: 'sección de cuerdas · BENZAI' };
    return { pan: 0 };
  }
  if (grupo.length >= 2 && R.par) {
    const conLado = grupo.filter(g => g.lado), i = grupo.indexOf(p);
    if (p.lado) return { pan: p.lado * R.par, par: true };
    if (conLado.length) return { pan: 0, motivo: 'sin lado en el nombre: al centro, fuera del par' };
    const sinLado = grupo.filter(g => !g.lado), j = sinLado.indexOf(p); return { pan: (j % 2 ? 1 : -1) * R.par, par: true };
  }
  if (papel === 'solista') return { pan: .25 };
  if (esGuitarra(papel) && hayVoz) return { pan: -.25 };
  return { pan: R.pan };
}
const GUITARRAS = new Set(['electrica', 'acustica', 'solista', 'di']);
export const esGuitarra = p => GUITARRAS.has(p);
export const esVoz = p => p === 'voz' || p === 'guia';

/** Compresor por función a partir de los niveles medidos (GuitAIr; BENZAI conserva la dinámica y no comprime pistas). */
export function proponerCompresor(papel, r) {
  const base = PAPELES[papel]?.comp; if (!base) return null;
  // Guitarras saturadas ya llegan comprimidas por el amplificador: cresta baja ⇒ no se comprime.
  if (esGuitarra(papel) && r.cresta < 12) return { off: true, motivo: `cresta de ${fx(r.cresta)} dB: el amplificador ya la comprime` };
  if (!Number.isFinite(r.p95)) return null;
  const thr = r1(clamp(r.p95 - 6, -50, -6)), gr = Math.max(0, (r.p50 + 3 - thr) * (1 - 1 / base.ratio));
  return { on: true, thr, ratio: base.ratio, att: base.att, rel: base.rel, knee: 6, rms: !!base.rms, auto: false, makeup: r1(clamp(gr * .5, 0, 6)), motivo: `picos habituales en ${fx(r.p95)} dBFS · umbral 6 dB por debajo, ${base.ratio}:1` };
}
/** EQ por función: paso alto y una corrección pequeña de barro/presencia (GuitAIr, ±2 dB como máximo). */
export function proponerEq(papel, r, contexto = {}) {
  const p = PAPELES[papel] ?? PAPELES.otro, [g, mg, m, pr, br] = r.espectro, eq = { on: true, hpOn: p.hp > 20.5, hp: p.hp, hpSlope: p.hpSlope ?? 0 }, notas = [];
  if (esGuitarra(papel) && contexto.hayBajo) { eq.hp = Math.max(eq.hp, 100); notas.push('paso alto a 100 Hz para dejar los graves al bajo'); }
  if (papel === 'bajo' && contexto.hayBombo) notas.push('el bombo comparte los graves: escucha juntos bombo y bajo');
  const barro = mg - m;
  if ((esGuitarra(papel) || esVoz(papel) || papel === 'teclado') && barro > 4) { const d = -Math.min(2, r1((barro - 4) / 2 + 1)); Object.assign(eq, { mid: d, midf: 300, midq: 1 }); notas.push(`medios graves ${fx(barro)} dB sobre los medios: ${fx(d)} dB en 300 Hz`); }
  if (esVoz(papel) && pr - mg < -8) { Object.assign(eq, { hmid: 1.5, hmidf: 3000, hmidq: .9 }); notas.push('poca presencia: +1,5 dB en 3 kHz'); }
  // Cuerdas frotadas con micrófono cercano (GuitAIr, evaluación AlbumDB Heart): los violines llegaban con la presencia
  // (2–6 kHz) 2–4 dB bajo los medios y la mezcla quedaba +6,6 dB sobre el máster profesional en esa banda.
  if (papel === 'cuerdas' && pr - m > -8) { const d = -Math.min(2, r1((pr - m + 8) / 2)); Object.assign(eq, { hmid: d, hmidf: 3500, hmidq: .9 }); notas.push(`presencia ${fx(pr - m)} dB respecto de los medios (toma cercana): ${fx(d)} dB en 3,5 kHz`); }
  if (papel === 'aereos' || papel === 'bateria') { if (br < -22) { Object.assign(eq, { high: 1.5, highf: 8000 }); notas.push('poco brillo: +1,5 dB desde 8 kHz'); } }
  return { eq, notas };
}

// ---------- destinos del máster ----------
// Sonoridad y techo. BENZAI: «define el destino, el objetivo y el techo de pico verdadero» (escuela, entrega-de-master).
export const DESTINOS = {
  streaming: { nombre: 'Spotify / YouTube / TIDAL', lufs: -14, techoDbtp: -1 },
  apple: { nombre: 'Apple Music', lufs: -16, techoDbtp: -1 },
  cd: { nombre: 'CD / club (fuerte)', lufs: -9, techoDbtp: -0.3 },
  ebu: { nombre: 'EBU R128 · radio y TV', lufs: -23, techoDbtp: -1, lraMax: 20 },
};
// Estilos de dinámica: «conservar» replica el límite de BENZAI compararDinamica (≤ 3 dB de reducción, solo limitador);
// «banda» (GuitAIr): si el limitador tuviera que reducir más de 3 dB, entra antes una compresión de bus suave (2:1) y el
// limitador puede llegar a 5 dB; más allá se presenta el compromiso en vez de aplastar. «denso» (GuitAIr) sólo si el
// usuario lo elige: hasta 8 dB de limitación para acercarse a −14 LUFS con mezclas muy dinámicas.
export const ESTILOS = {
  conservar: { nombre: 'Conservar dinámica (BENZAI · ≤ 3 dB)', limMax: 3, glue: false },
  // «Banda»: el bus 2:1 queda como opción apagada. Medido con la cadena real (AlbumDB Extraordinary, −13,6 LUFS): con el bus
  // a P90 − 2 dB el LRA bajaba de 7,9 a 5,8 LU sin mejorar el PLR (12,6 frente a 12,8 dB); a P90 − 4 dB, a 5,4. En Heart el
  // máster CD quedó en LRA 4,3 con el bus (referencia profesional 6,2). «Denso» lo mantiene encendido.
  banda: { nombre: 'Banda / guitarras (limitador · PLR baja ≤ 8 dB, nunca < 8 dB; bus 2:1 opcional)', limMax: 8, glue: true, glueOpcional: true, plrMin: 8, lraCaida: 3 },
  denso: { nombre: 'Denso para streaming (bus 2:1 + limitador · PLR baja ≤ 11 dB, nunca < 6 dB)', limMax: 11, glue: true, plrMin: 6, lraCaida: 5 },
};

/** Plan del máster a un destino a partir de la medición del premáster (limitador apagado). */
export function planMaster(pre, destino, estilo = 'banda', opciones = {}) {
  const ev = evaluarEntrega({ programaCompleto: true, integradoLufs: pre.integrado, truePeakDbtp: pre.truePeak }, destino);
  if (ev.estado === 'medir_programa' || ev.estado === 'definir_destino') return { estado: ev.estado, texto: ev.estado === 'medir_programa' ? 'La mezcla no tiene sonoridad medible: reproduce o importa audio antes de masterizar.' : 'Elige un destino.' };
  const e = ESTILOS[estilo] ?? ESTILOS.banda, techoInterno = destino.techoDbtp - .1, pasos = [];
  const compromiso = Math.max(0, ev.necesaria - (ev.margen - .1));
  let glue = null, glueGr = 0;
  if (compromiso > 3 && e.glue && Number.isFinite(pre.p90)) { glue = { on: true, thr: r1(pre.p90 - 4), ratio: 2, att: 30, rel: 200, knee: 6, rms: true, auto: true, makeup: 0, scHpf: 100 }; glueGr = e.glueOpcional ? 0 : 2; pasos.push(e.glueOpcional ? 'compresión de bus 2:1 opcional, apagada por defecto (a igual sonoridad quitaba unos 2 LU de LRA sin mejorar el PLR)' : 'compresión de bus 2:1 (ataque 30 ms, liberación automática, detector RMS con paso alto lateral a 100 Hz), unos 2 dB en los pasajes fuertes'); }
  // limMax es la caída máxima del PLR (pico verdadero − sonoridad) entre premáster y máster; con el pico en el techo,
  // cada LU de más es 1 dB menos de PLR. «Banda» y «Denso» tienen además un PLR mínimo (GuitAIr, evaluación AlbumDB).
  const plrTope = Number.isFinite(e.plrMin) ? Math.max(0, e.plrMin - (destino.techoDbtp - destino.lufs)) : 0;
  // La reducción que cuenta para el presupuesto es la de los picos habituales (P99 por bloque de 100 ms), no la del golpe más
  // fuerte; la reducción en el pico máximo se informa aparte.
  const picoRef = Number.isFinite(pre.picoP99) ? Math.min(pre.truePeak, pre.picoP99) : pre.truePeak;
  let ganancia = ev.necesaria + glueGr, reduccion = Math.max(0, pre.truePeak + ganancia - glueGr - techoInterno), habitual = Math.max(0, picoRef + ganancia - glueGr - techoInterno), alcanzable = destino.lufs, recorte = 0;
  if (habitual > e.limMax || plrTope > 0) { recorte = Math.max(0, habitual - e.limMax, plrTope); ganancia -= recorte; alcanzable = r1(destino.lufs - recorte); reduccion = Math.max(0, reduccion - recorte); habitual = Math.max(0, habitual - recorte); }
  pasos.unshift(`ganancia de ${ganancia >= 0 ? '+' : ''}${fx(ganancia)} dB en el master`);
  pasos.push(`limitador de pico verdadero con techo ${fx(destino.techoDbtp)} dBTP${reduccion > 0 ? `, hasta ${fx(reduccion)} dB de reducción en el pico máximo${habitual < reduccion - .5 ? ` y ${fx(habitual)} dB en los picos habituales (P99)` : ''}` : ''}`);
  let tono = null;
  if (opciones.tono) { tono = { mid: -0.8, midf: 520, midq: .8, high: 1.1, highf: 4700 }; pasos.push('tono suave de AInstein: −0,8 dB en 520 Hz y +1,1 dB desde 4,7 kHz (BENZAI set-master-entrega.py)'); }
  const texto = ev.estado === 'comprobar_entrega' ? `La ganancia lineal alcanza ${fx(destino.lufs)} LUFS sin pasar ${fx(destino.techoDbtp)} dBTP.` :
    recorte > .05 ? `Para ${fx(destino.lufs)} LUFS harían falta ${fx(compromiso)} dB de reducción de picos. Con «${e.nombre}» propongo quedarse en ${fx(alcanzable)} LUFS y presentarte el compromiso (BENZAI: no aplastar sin aprobación).` :
      `Para ${fx(destino.lufs)} LUFS hacen falta ${fx(compromiso)} dB de control de picos.`;
  return { estado: ev.estado, ganancia: r1(ganancia), glue, glueGr, glueOpcional: !!(glue && e.glueOpcional), limitador: { on: true, techo: destino.techoDbtp }, reduccionPrevista: r1(reduccion), reduccionHabitual: r1(habitual), alcanzable, compromiso: r1(compromiso), tono, pasos, texto, ev };
}
/** Comparación espectral con una referencia (dB por banda, positivo = la mezcla tiene más). */
export function compararEspectro(mezcla, ref) { return mezcla.map((v, i) => r1(v - ref[i])); }
/** EQ de master sugerida para acercarse a la referencia: sólo estantes suaves, ±1,5 dB (GuitAIr). */
export function eqHaciaReferencia(dif) {
  const [g, mg, , pr, br] = dif, eq = {}, notas = [];
  if (Math.abs(g) >= 2) { eq.low = r1(clamp(-g / 2, -1.5, 1.5)); eq.lowf = 100; notas.push(`graves ${g > 0 ? '+' : ''}${fx(g)} dB frente a la referencia`); }
  if (Math.abs(mg) >= 2.5) { eq.mid = r1(clamp(-mg / 2, -1.5, 1.5)); eq.midf = 300; eq.midq = .8; notas.push(`medios graves ${mg > 0 ? '+' : ''}${fx(mg)} dB`); }
  const alto = (pr + br) / 2; if (Math.abs(alto) >= 2) { eq.high = r1(clamp(-alto / 2, -1.5, 1.5)); eq.highf = 5000; notas.push(`presencia y brillo ${alto > 0 ? '+' : ''}${fx(alto)} dB`); }
  return { eq, notas };
}

/** Siguiente ganancia del master en la verificación por render (GuitAIr).
 *  historial: renders medidos [{vol, integrado, truePeak, lra, bus}] (vol = ganancia del master en dB, bus = compresor de
 *  bus encendido); pre: premáster medido (limitador y bus apagados, master a 0 dB).
 *  Antes se sumaba lo que faltaba con pendiente 1 y se paraba cuando una ESTIMACIÓN de la reducción del limitador
 *  (pico del premáster + ganancia − 2 dB supuestos del bus − pico medido) tocaba el tope. La estimación no contaba la
 *  sonoridad que quita el propio limitador (≈ 0,1–0,2 LU por dB de reducción, medido) y el lazo se paraba antes: el
 *  máster CD/club quedaba en −12,2 LUFS, 0,9 LU por debajo de su propio compromiso.
 *  Ahora el freno se MIDE en cada render: (1) caída del PLR frente al premáster ≤ limMax del estilo; (2) PLR ≥ plrMin;
 *  (3) LRA ≥ LRA del premáster − lraCaida. Si (3) falla con el bus encendido, se propone apagar el bus (en AlbumDB el
 *  bus a P90 − 4 dB quitó 2–3,5 LU de LRA sin bajar el PLR a igual sonoridad). La pendiente (LU por dB) es la medida. */
export function siguienteGananciaMaster(historial, objetivo, pre, estilo) {
  const e = ESTILOS[estilo] ?? ESTILOS.banda, u = historial.at(-1); if (!u) return { parar: true, motivo: 'sin_render' };
  // La caída se mide con el pico robusto (P99 por bloque) si está; el PLR mínimo, con el pico verdadero.
  const robusto = Number.isFinite(u.p99) && Number.isFinite(pre.picoP99);
  const falta = objetivo - u.integrado, plr = u.truePeak - u.integrado, caida = robusto ? (pre.picoP99 - pre.integrado) - (u.p99 - u.integrado) : (pre.truePeak - pre.integrado) - plr;
  const plrMin = e.plrMin ?? -Infinity, lraMin = Number.isFinite(e.lraCaida) && Number.isFinite(pre.lra) ? pre.lra - e.lraCaida : -Infinity;
  const base = { falta, plr, caida, presupuesto: e.limMax, lraMin };
  if (Number.isFinite(u.lra) && u.lra < lraMin - .05) {
    if (u.bus) return { parar: false, quitarBus: true, vol: u.vol, motivo: 'lra_bus', ...base };
    if (falta < .2) { const paso = clamp(-(lraMin - u.lra), -3, -.2); return { parar: false, vol: Math.round((u.vol + paso) * 10) / 10, paso, motivo: 'lra', ...base }; }
  }
  if (Math.abs(falta) <= .2) return { parar: true, motivo: 'objetivo', ...base };
  let pendiente = 1;
  const previo = historial.length >= 2 && historial.at(-2).bus === u.bus ? historial.at(-2) : null;
  if (previo) { const dv = u.vol - previo.vol; if (Math.abs(dv) >= .05) pendiente = clamp((u.integrado - previo.integrado) / dv, .3, 1.2); }
  else if (pre.integrado + u.vol - u.integrado > .5 && !u.bus) pendiente = .85;  // ya limita: rinde menos de 1 LU por dB
  let sube = falta;
  if (falta > 0) {
    // Con el pico en el techo, cada LU de más baja el PLR 1 dB: lo que queda de presupuesto es lo que se puede subir.
    sube = Math.min(falta, e.limMax - caida, plr - plrMin);
    if (sube < .1) return { parar: true, motivo: e.limMax - caida < plr - plrMin ? 'presupuesto' : 'plr_minimo', ...base };
  }
  const paso = clamp(sube / pendiente, -8, 4);
  if (Math.abs(paso) < .05) return { parar: true, motivo: 'paso_minimo', ...base };
  return { parar: false, vol: Math.round((u.vol + paso) * 10) / 10, paso, pendiente, ...base };
}
