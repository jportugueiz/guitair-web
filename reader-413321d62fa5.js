// Lector de Super Genius (JavaScript: Node y navegador). Mismo algoritmo que lector/supergenius.py.
// Solo lectura, sin dependencias.
//
//   Node:       import {cargarDesdeCarpeta} from './supergenius.mjs';
//               const sg = await cargarDesdeCarpeta('C:/Users/jport/OneDrive/Escritorio/Super Genius');
//   Navegador:  const sg = new SuperGenius(datos)   // datos = {version, glosario:[...], saber:{archivo: texto}}
//               (herramientas/empaquetar_web.py genera ese objeto para incrustarlo en una página, p. ej. Orbital)
//
//   sg.normalizar('Apague el bck')            → 'apaga el contra'
//   sg.terminos('el back en ámbar', 'luces')  → entradas del glosario
//   sg.buscar('¿qué es LUFS?', 3)             → temas del saber (cada uno con «equivalentes» de otras máquinas)
//   await sg.anotar('benzai-cam', 'frase', {respondio, esperado})  → corrección a la bandeja (solo Node)
//
// Lo aprendido y aceptado (aprendizaje/aplicado.json, o datos.aprendido) se aplica al cargar, igual que en Python.

const PALABRA = /[a-z0-9ñ]+/g;
const VACIAS = new Set(`a al algo como con cual cuales de del desde donde el ella en entre era es esa ese eso esta este esto hay la las le les lo los mas me mi mis muy no o para pero por que se si sin sobre su sus te tu un una uno unos y ya yo
the and for with from of to in on is are what how`.split(/\s+/));

export const sinTildes = t => String(t).toLowerCase().normalize('NFD')
  .replace(/n\u0303/g, 'ñ').replace(/[\u0300-\u036f]/g, '');
const palabras = t => (sinTildes(t).match(PALABRA) || []).filter(w => !VACIAS.has(w));
export function raiz(w) {
  for (const suf of ['aciones', 'acion', 'mente', 'ciones', 'cion', 'es', 's'])
    if (w.length > suf.length + 3 && w.endsWith(suf)) return w.slice(0, -suf.length);
  return w;
}
const escapar = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REEMPLAZA = new Set(['error_tipeo', 'usted_a_tu', 'dialecto', 'abreviatura']);
const NO_VARIANTE = new Set(['error_tipeo', 'usted_a_tu', 'dialecto', 'numero']);

export class SuperGenius {
  constructor({version, glosario, saber, aprendido = {}}) {
    this.version = version;
    this.aprendido = aprendido;
    this.glosario = [...glosario, ...(aprendido.glosario || [])].filter(g => g.estado !== 'retirado');
    this.reemplazos = new Map();
    for (const g of this.glosario)
      if (REEMPLAZA.has(g.clase) && typeof g.canonico === 'string')
        for (const v of g.variantes || []) this.reemplazos.set(sinTildes(v), sinTildes(g.canonico));
    this.patrones = [];
    for (const g of this.glosario)
      for (const p of g.patrones || []) {
        try { this.patrones.push([new RegExp('(?<![a-z0-9])(?:' + p + ')(?![a-z0-9])'), g]); } catch { /* patrón solo de Python */ }
      }
    this.temas = [];
    for (const archivo of Object.keys(saber).sort()) {
      if (archivo.endsWith('FALTANTES.md')) continue;
      let actual = null;
      for (const linea of saber[archivo].split(/\r?\n/)) {
        if (linea.startsWith('## ')) {
          const [c, t, p] = linea.slice(3).split('|').map(x => x.trim());
          actual = {clave: c, titulo: t, palabras: p, archivo, texto: []};
          this.temas.push(actual);
        } else if (actual && !linea.startsWith('# ')) actual.texto.push(linea);
      }
    }
    for (const t of this.temas) t.texto = t.texto.join('\n').trim();
    const extra = aprendido.palabras || {};
    for (const t of this.temas) if (extra[t.clave]) t.palabras = [t.palabras, ...extra[t.clave]].join(', ');
    this.equivalentes = new Map();
    for (const grupo of aprendido.equivalencias || [])
      for (const c of grupo) this.equivalentes.set(c, [...new Set([...(this.equivalentes.get(c) || []), ...grupo.filter(x => x !== c)])].sort());
    this.#indexar();
  }

  #indexar() {
    const df = new Map();
    this.docs = this.temas.map(t => {
      const bolsa = new Map();
      for (const [campo, peso] of [[t.titulo, 3], [t.palabras, 3], [t.clave.replaceAll('_', ' '), 1.5], [t.texto, 1]])
        for (const w of palabras(campo)) { const r = raiz(w); bolsa.set(r, (bolsa.get(r) || 0) + peso); }
      for (const r of bolsa.keys()) df.set(r, (df.get(r) || 0) + 1);
      return bolsa;
    });
    const n = this.docs.length;
    this.idf = new Map([...df].map(([r, d]) => [r, Math.log(1 + (n - d + 0.5) / (d + 0.5))]));
    this.largo = this.docs.map(b => [...b.values()].reduce((a, x) => a + x, 0));
    this.largoMedio = this.largo.reduce((a, x) => a + x, 0) / Math.max(1, n);
  }

  normalizar(texto) {
    return (sinTildes(texto).match(PALABRA) || []).map(w => this.reemplazos.get(w) ?? w).join(' ');
  }

  terminos(texto, dominio = null) {
    const t = this.normalizar(texto), vistos = new Set(), salida = [];
    for (const [rx, g] of this.patrones)
      if ((!dominio || g.dominio === dominio) && !vistos.has(g.id) && rx.test(t)) { vistos.add(g.id); salida.push(g); }
    for (const g of this.glosario) {
      if (vistos.has(g.id) || (dominio && g.dominio !== dominio) || NO_VARIANTE.has(g.clase)) continue;
      for (const v of g.variantes || [])
        if (new RegExp('(?<![a-z0-9])' + escapar(sinTildes(v)) + '(?![a-z0-9])').test(t)) { vistos.add(g.id); salida.push(g); break; }
    }
    return salida;
  }

  buscar(pregunta, limite = 3, dominioArchivo = null) {
    const consulta = new Set(palabras(this.normalizar(pregunta)).map(raiz));
    const k1 = 1.2, b = 0.75, puntajes = [];
    this.docs.forEach((bolsa, i) => {
      if (dominioArchivo && !this.temas[i].archivo.startsWith(dominioArchivo)) return;
      let s = 0;
      for (const r of consulta) {
        const tf = bolsa.get(r);
        if (tf) s += this.idf.get(r) * tf * (k1 + 1) / (tf + k1 * (1 - b + b * this.largo[i] / this.largoMedio));
      }
      if (s > 0) puntajes.push([Math.round(s * 1e6) / 1e6, i]);
    });
    puntajes.sort((x, y) => y[0] - x[0] || (this.temas[x[1]].clave < this.temas[y[1]].clave ? -1 : 1));
    return puntajes.slice(0, limite).map(([s, i]) => ({clave: this.temas[i].clave, titulo: this.temas[i].titulo, archivo: this.temas[i].archivo, puntaje: s,
      equivalentes: this.equivalentes.get(this.temas[i].clave) || []}));
  }

  // Deja una corrección en aprendizaje/bandeja/ (solo si se cargó desde una carpeta). No cambia nada por sí misma.
  async anotar(maquina, pregunta, {respondio = null, esperado = null, nota = 'comprension', comentario = ''} = {}) {
    if (!this.carpeta) return null;
    const fs = await import('node:fs'), path = await import('node:path'), crypto = await import('node:crypto');
    const d = path.join(this.carpeta, 'aprendizaje', 'bandeja');
    fs.mkdirSync(d, {recursive: true});
    const f = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const id = 'B-' + f.slice(0, 10).replaceAll('-', '') + '-' + f.slice(11, 19).replaceAll(':', '') + '-' + crypto.randomBytes(3).toString('hex');
    fs.writeFileSync(path.join(d, id + '.json'), JSON.stringify({id, fecha: f, maquina, version: this.version, pregunta, respondio, esperado, nota, comentario}, null, 1) + '\n');
    return id;
  }
}

export async function cargarDesdeCarpeta(raizPaquete, {verificar = true} = {}) {
  const fs = await import('node:fs'), path = await import('node:path'), crypto = await import('node:crypto');
  const leer = r => fs.readFileSync(path.join(raizPaquete, r), 'utf8');
  if (verificar)
    for (const linea of leer('MANIFIESTO_SHA256.txt').split('\n').filter(Boolean)) {
      const [h, ruta] = [linea.slice(0, 64), linea.slice(66)];
      if (crypto.createHash('sha256').update(fs.readFileSync(path.join(raizPaquete, ruta))).digest('hex') !== h)
        throw new Error(`Super Genius: ${ruta} no coincide con el manifiesto; no se carga esta versión`);
    }
  const recorrer = d => fs.readdirSync(path.join(raizPaquete, d), {withFileTypes: true})
    .flatMap(e => e.isDirectory() ? recorrer(d + '/' + e.name) : [d + '/' + e.name]);
  const glosario = recorrer('glosario').filter(f => f.endsWith('.jsonl')).sort()
    .flatMap(f => leer(f).split('\n').filter(l => l.trim()).map(l => JSON.parse(l)));
  const saber = Object.fromEntries(recorrer('saber').filter(f => f.endsWith('.md')).map(f => [f, leer(f)]));
  const aprendido = fs.existsSync(path.join(raizPaquete, 'aprendizaje/aplicado.json')) ? JSON.parse(leer('aprendizaje/aplicado.json')) : {};
  const sg = new SuperGenius({version: leer('VERSION').trim(), glosario, saber, aprendido});
  sg.carpeta = raizPaquete;
  return sg;
}
