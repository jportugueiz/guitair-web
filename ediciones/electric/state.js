/* Browser-local control model. DSP limits and factory sounds come from app/model.py.
 * Each visitor owns an isolated localStorage library; nothing is sent to a server.
 * All sound transitions must synchronously pass beforeCommit before they are adopted.
 */
export class ValidationError extends Error { constructor(message) { super(message); this.name = 'ValidationError'; } }
export class ConcertLocked extends ValidationError { constructor(message) { super(message); this.name = 'ConcertLocked'; } }
export class StaleState extends ValidationError { constructor(message) { super(message); this.name = 'StaleState'; } }
export class ApprovalRequired extends ValidationError { constructor(message) { super(message); this.name = 'ApprovalRequired'; } }
export class UnsupportedCommand extends ValidationError { constructor(message) { super(message); this.name = 'UnsupportedCommand'; } }

const MAX_BYTES = 8 * 1024 * 1024, MAX_PRESETS = 128, MAX_VERSIONS = 16, MAX_HISTORY = 128;
const HIERARCHY_KEYS = ['artist', 'guitar', 'show', 'song', 'section'];
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;
// Schema 1 is accepted only with its complete, original parameter set.
const LEGACY_KEYS = [
  'bypass','input_gain_db','output_gain_db','eq_enabled','hp_hz','lp_hz','low_db','mid_db','high_db','low_hz','mid_hz','high_hz','mid_q','notch_hz','notch_q','notch_db',
  'comp_enabled','comp_rms','comp_threshold_db','comp_ratio','comp_attack_ms','comp_release_ms','comp_knee_db','comp_makeup_db',
  'delay_enabled','delay_sync','delay_ping_pong','delay_ms','bpm','delay_beats','delay_mix','delay_feedback','delay_hp_hz','delay_lp_hz',
  'reverb_enabled','reverb_mix','reverb_decay','reverb_damping','reverb_predelay_ms','mod_enabled','mod_type','mod_mix','mod_rate_hz','mod_depth_ms','mod_feedback',
  'polarity','saturation_enabled','saturation_drive','solo_boost_db','solo_presence_db','solo_delay_mix','loop_quantize','loop_beats','loop_level','loop_feedback','order'
];
const clone = value => structuredClone(value);
const equal = (a, b) => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
  }
  return false;
};
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const now = () => new Date().toISOString();
const uuid = () => globalThis.crypto?.randomUUID?.().replaceAll('-', '') ||
  `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;

function exactKeys(value, required, context) {
  if (!isObject(value) || Object.keys(value).length !== required.length || required.some(k => !Object.hasOwn(value, k)))
    throw new ValidationError(`Campos de ${context} inválidos; se requieren: ${required.join(', ')}.`);
  return value;
}
function text(value, context, limit = 80) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || /[\u0000-\u001f]/u.test(value))
    throw new ValidationError(`${context}: texto no vacío de hasta ${limit} caracteres, sin controles.`);
  return value.trim();
}
function integer(value, lo, hi, context) {
  if (!Number.isSafeInteger(value) || value < lo || value > hi)
    throw new ValidationError(`${context}: entero entre ${lo} y ${hi}.`);
  return value;
}
function boolean(value, context) {
  if (typeof value !== 'boolean') throw new ValidationError(`${context} debe ser booleano.`);
  return value;
}

/** Strict JSON parser: rejects duplicate keys, excessive nesting and non-JSON values. */
export function decodeJSON(raw) {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).byteLength > MAX_BYTES)
    throw new ValidationError('Archivo demasiado grande (máximo 8 MiB) o texto inválido.');
  let position = 0;
  const fail = () => { throw new ValidationError('JSON inválido, duplicado o demasiado anidado.'); };
  const whitespace = () => { while (/\s/u.test(raw[position] ?? '') && position < raw.length) {
    if (!' \t\r\n'.includes(raw[position])) fail();
    position++;
  } };
  const string = () => {
    const start = position++;
    while (position < raw.length) {
      const c = raw[position++];
      if (c === '"') {
        try { return JSON.parse(raw.slice(start, position)); } catch { fail(); }
      }
      if (c === '\\') position++;
      else if (c.charCodeAt(0) < 32) fail();
    }
    fail();
  };
  const read = (depth = 0) => {
    if (depth > 64) fail();
    whitespace();
    const c = raw[position];
    if (c === '"') return string();
    if (c === '{') {
      position++; whitespace();
      const result = Object.create(null), seen = new Set();
      if (raw[position] === '}') { position++; return result; }
      while (position < raw.length) {
        whitespace(); if (raw[position] !== '"') fail();
        const key = string();
        if (seen.has(key)) fail();
        seen.add(key); whitespace();
        if (raw[position++] !== ':') fail();
        result[key] = read(depth + 1); whitespace();
        const delimiter = raw[position++];
        if (delimiter === '}') return result;
        if (delimiter !== ',') fail();
      }
      fail();
    }
    if (c === '[') {
      position++; whitespace(); const result = [];
      if (raw[position] === ']') { position++; return result; }
      while (position < raw.length) {
        result.push(read(depth + 1)); whitespace();
        const delimiter = raw[position++];
        if (delimiter === ']') return result;
        if (delimiter !== ',') fail();
      }
      fail();
    }
    for (const [token, value] of [['true', true], ['false', false], ['null', null]]) {
      if (raw.startsWith(token, position)) { position += token.length; return value; }
    }
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u.exec(raw.slice(position));
    if (!match) fail();
    position += match[0].length;
    const number = Number(match[0]);
    if (!Number.isFinite(number)) fail();
    return number;
  };
  const value = read(); whitespace();
  if (position !== raw.length) fail();
  return value;
}
function encodeJSON(document) {
  let raw;
  try {
    raw = JSON.stringify(document, (_key, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) throw new ValidationError('Número no finito.');
      if (typeof value === 'bigint' || typeof value === 'function' || typeof value === 'undefined')
        throw new ValidationError('Valor no compatible con JSON.');
      return value;
    });
  } catch { throw new ValidationError('No se puede serializar el documento.'); }
  if (new TextEncoder().encode(raw).byteLength > MAX_BYTES)
    throw new ValidationError('La biblioteca excede el máximo de 8 MiB.');
  return raw;
}

export function validateParams(values, specs, complete = true) {
  if (!isObject(specs) || !isObject(values) || Object.keys(values).some(k => !Object.hasOwn(specs, k)))
    throw new ValidationError('Parámetros desconocidos o estructura inválida.');
  if (complete && (Object.keys(values).length !== Object.keys(specs).length || Object.keys(specs).some(k => !Object.hasOwn(values, k))))
    throw new ValidationError('El preset debe incluir todos los parámetros DSP.');
  const result = {};
  for (const [key, value] of Object.entries(values)) {
    const spec = specs[key];
    // Versiones anteriores permitían hasta +12 dB. Conservar el resto del sonido al pasar a +6 dB.
    if (key === 'comp_makeup_db' && spec.max === 6 && typeof value === 'number' && value > 6 && value <= 12) {
      result[key] = 6;
      continue;
    }
    if (spec.kind === 'boolean') boolean(value, key);
    else if (spec.kind === 'order') {
      if (!Array.isArray(value) || value.length !== 5 || value.some(v => !Number.isInteger(v)) ||
          [...value].sort().some((v, i) => v !== i))
        throw new ValidationError('order debe ser una permutación de [0, 1, 2, 3, 4].');
    } else if (spec.kind === 'integer') {
      integer(value, spec.min, spec.max, key);
      if(spec.choice_ids && !spec.choice_ids.includes(value) && !(key==='amp_type' && (value===1 || value===2)))
        throw new ValidationError('El modelo de amplificador pertenece a otra edición de GuitAIr.');
    }
    else if (typeof value !== 'number' || !Number.isFinite(value) || value < spec.min || value > spec.max)
      throw new ValidationError(`${key}: valor finito entre ${spec.min} y ${spec.max}.`);
    result[key] = clone(value);
  }
  if (complete && result.hp_hz >= result.lp_hz)
    throw new ValidationError('El pasa-altos debe estar por debajo del pasa-bajos.');
  return result;
}
function validateHierarchy(value) {
  exactKeys(value, HIERARCHY_KEYS, 'jerarquía');
  return Object.fromEntries(HIERARCHY_KEYS.map(k => [k, text(value[k], k)]));
}

function validateBoard(board) {
  const hasMic=isObject(board)&&Object.hasOwn(board,'mic');
  // El guardado actual omite Órbita. Una copia antigua aún puede traer sus controles.
  const hasOrbit=isObject(board)&&Object.hasOwn(board,'orbit');
  exactKeys(board,['layout','rack',...(hasMic?['mic']:[]),...(hasOrbit?['orbit']:[])],'pedalera');
  if(hasMic){
    const m=board.mic;
    exactKeys(m,['model','position','distance','angle'],'micrófono');
    if(!['direct', 'dynamic', 'ribbon', 'condenser', 'shure-sm57', 'sennheiser-md-421-ii', 'royer-r-121', 'sennheiser-e609', 'sennheiser-e906', 'beyerdynamic-m-160', 'akg-c414-xlii', 'neumann-u-87-ai', 'electro-voice-re20', 'akg-d112'].includes(m.model))throw new ValidationError('Micrófono desconocido.');
    integer(m.position,-100,100,'Posición');
    integer(m.distance,2,100,'Distancia');
    integer(m.angle,0,75,'Ángulo');
  }
  const {layout,orbit,rack}=board;
  if(!Array.isArray(layout)||layout.length>64||layout.some(id=>typeof id!=='string'||!/^[a-z0-9_-]{1,40}$/i.test(id))||new Set(layout).size!==layout.length)
    throw new ValidationError('Orden de pedalera inválido.');
  const unit=v=>Number.isFinite(v)&&v>=0&&v<=1;
  if(hasOrbit){
    const keys=['mix','drive','pitch','space','feedback'];
    exactKeys(orbit,[...keys,'enabled'],'Órbita');
    if(!keys.every(k=>unit(orbit[k]))||typeof orbit.enabled!=='boolean')throw new ValidationError('Ajustes de Órbita inválidos.');
  }
  if(rack!==null){
    const fields=['mask','controls']
    if(rack.expressionSteps===10)fields.push('expressionSteps')
    if(typeof rack.dropMomentary==='boolean')fields.push('dropMomentary')
    exactKeys(rack,fields,'banco de efectos');
    integer(rack.mask,0,127,'Pedales');
    if(!Array.isArray(rack.controls)||rack.controls.length!==7||!rack.controls.every((row,i)=>Array.isArray(row)&&row.length===(i===3?7:3)&&row.every(unit)))
      throw new ValidationError('Ajustes de pedales inválidos.');
  }
  return clone(board);
}
function validatePresets(value, specs) {
  if (!Array.isArray(value) || value.length > MAX_PRESETS)
    throw new ValidationError(`Máximo ${MAX_PRESETS} presets por biblioteca.`);
  const seen = new Set();
  return value.map(preset => {
    exactKeys(preset, ['id', 'name', 'hierarchy', 'origin', 'versions'], 'preset');
    const id = text(preset.id, 'ID');
    if (!ID_PATTERN.test(id) || seen.has(id)) throw new ValidationError('ID de preset inválido o duplicado.');
    seen.add(id);
    if (!['factory', 'user'].includes(preset.origin)) throw new ValidationError('Origen de preset inválido.');
    if (!Array.isArray(preset.versions) || preset.versions.length < 1 || preset.versions.length > MAX_VERSIONS)
      throw new ValidationError(`Cada preset requiere 1..${MAX_VERSIONS} versiones.`);
    let previous = 0;
    const versions = preset.versions.map(version => {
      const extra=Object.hasOwn(version,'board');
      exactKeys(version, ['version', 'params', 'verified', 'created_at',...(extra?['board']:[])], 'versión');
      integer(version.version, 1, 2 ** 31 - 1, 'Versión');
      if (version.version <= previous) throw new ValidationError('Las versiones deben ser crecientes.');
      previous = version.version;
      return {...(extra?{board:validateBoard(version.board)}:{}),version: version.version, params: validateParams(version.params, specs),
        verified: boolean(version.verified, 'verified'), created_at: text(version.created_at, 'Fecha', 50)};
    });
    return {id, name: text(preset.name, 'Nombre'), hierarchy: validateHierarchy(preset.hierarchy), origin: preset.origin, versions};
  });
}

function migrateLegacy(document, defaults, specs) {
  if(isObject(document)&&[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20].includes(document.schema_version)&&['pedalera-state','pedalera-presets'].includes(document.kind))return migrateLegacy({...clone(document),schema_version:2},defaults,specs);
  if(isObject(document)&&document.schema_version===2&&['pedalera-state','pedalera-presets'].includes(document.kind)){
    const masterKeys=Object.keys(specs).filter(k=>k.startsWith('master_eq31_'));
    const AMP_SWITCH_KEYS=['twin_channel','twin_bright_normal','twin_bright_vibrato','twin_reverb','twin_speed','twin_intensity','bassman_channel','bassman_normal_volume','bassman_bright_volume'];
    const v19Specs=Object.fromEntries(Object.entries(specs).filter(([key])=>!AMP_SWITCH_KEYS.includes(key)));
    const STUDIO_FX_KEYS=['fx_routing','reverb_shimmer','delay_mod'];
    const v18Specs=Object.fromEntries(Object.entries(v19Specs).filter(([key])=>!STUDIO_FX_KEYS.includes(key)));
    const v17Specs=Object.fromEntries(Object.entries(v18Specs).filter(([key])=>key!=='instrument_source'));
    const v16Specs=Object.fromEntries(Object.entries(v18Specs).filter(([key])=>!key.startsWith('instrument_')));
    const v15Specs=Object.fromEntries(Object.entries(v16Specs).filter(([key])=>!['b15_interstage_enabled','b15_volume','b15_ultra_hi','b15_ultra_lo'].includes(key)));
    const v14Specs=Object.fromEntries(Object.entries(v15Specs).filter(([key])=>!['roland_space','fishman_phase'].includes(key)));
    const v13Specs=Object.fromEntries(Object.entries(v14Specs).filter(([key])=>key!=='amp_input_pad'));
    const v12Specs=Object.fromEntries(Object.entries(v13Specs).filter(([key])=>key!=='marshall_channel'));
    const v11Specs=Object.fromEntries(Object.entries(v12Specs).filter(([key])=>key!=='vox_tremolo'));
    const v10Specs=Object.fromEntries(Object.entries(v11Specs).filter(([key])=>!key.startsWith('amp_eq3_')&&!key.startsWith('aguilar_')));
    const v9Specs=Object.fromEntries(Object.entries(v10Specs).filter(([key])=>!key.startsWith('b15_')));
    const v8Specs=Object.fromEntries(Object.entries(v9Specs).filter(([key])=>!['orange_controls_enabled','orange_bass','orange_treble','orange_volume'].includes(key)));
    const v7Specs=Object.fromEntries(Object.entries(v8Specs).filter(([key])=>!key.startsWith('orange_fac_')));
    const v6Specs=Object.fromEntries(Object.entries(v7Specs).filter(([key])=>!key.startsWith('svt_')));
    const v5Specs=Object.fromEntries(Object.entries(v6Specs).filter(([key])=>key!=='reference_cab_enabled'));
    const withoutMaster=Object.fromEntries(Object.entries(v5Specs).filter(([key])=>!masterKeys.includes(key)));
    const added=new Set(['gate_enabled','gate_threshold_db','gate_attack_ms','gate_hold_ms','gate_release_ms','gate_range_db','ir_enabled','ir_mix','ir_gain_db','tuner_enabled','tuner_mute','tuner_reference_hz','reverb_fdn_enabled']);
    const next=clone(document);let migrated=false;
    const newKeys=['saturation_type','saturation_tone','saturation_level_db','wah_enabled','wah_auto','wah_position','wah_depth','wah_mix','pitch_enabled','pitch_semitones','pitch_mix','amp_enabled','amp_type','amp_gain','amp_tone','amp_level_db','cab_enabled','cab_type','cab_mix'];
    const oldSpecs=Object.fromEntries(Object.entries(withoutMaster).filter(([key])=>!added.has(key)&&!newKeys.includes(key)));
    const v3Specs=Object.fromEntries(Object.entries(withoutMaster).filter(([key])=>!newKeys.includes(key)));
    const expand=value=>{
      if(!isObject(value))return value;
      const count=Object.keys(value).length, targetCount=Object.keys(specs).length;
      if(count===targetCount)return value;
      if(count===192&&targetCount>=201)return {...clone(defaults),...validateParams(value,v19Specs)};
      if(count===189&&targetCount>=192)return {...clone(defaults),...validateParams(value,v18Specs)};
      if(count===188&&targetCount>=189)return {...clone(defaults),...validateParams(value,v17Specs)};
      if(count===179&&targetCount>=188)return {...clone(defaults),...validateParams(value,v16Specs)};
      if(count===175&&targetCount>=179)return {...clone(defaults),...validateParams(value,v15Specs)};
      if(count===173&&targetCount>=175)return {...clone(defaults),...validateParams(value,v14Specs)};
      if(count===172&&targetCount>=173)return {...clone(defaults),...validateParams(value,v13Specs)};
      if(count===171&&targetCount>=172)return {...clone(defaults),...validateParams(value,v12Specs)};
      if(count===170&&targetCount>=171)return {...clone(defaults),...validateParams(value,v11Specs)};
      if(count===164&&targetCount>=170)return {...clone(defaults),...validateParams(value,v10Specs)};
      if(count===161&&targetCount>=164)return {...clone(defaults),...validateParams(value,v9Specs)};
      if(count===157&&targetCount>=161)return {...clone(defaults),...validateParams(value,v8Specs)};
      if(count===155&&targetCount>=157)return {...clone(defaults),...validateParams(value,v7Specs)};
      if(count===149&&targetCount>=155)return {...clone(defaults),...validateParams(value,v6Specs)};
      if(count===148&&targetCount>=149)return {...clone(defaults),...validateParams(value,v5Specs)};
      const previous={116:withoutMaster,97:v3Specs,84:oldSpecs}[count];
      if(!previous||count>targetCount)return value;
      migrated=true;
      return {...clone(defaults),...validateParams(value,previous)};
    };
    if(Array.isArray(next.presets))for(const preset of next.presets)if(Array.isArray(preset?.versions))for(const version of preset.versions)if(isObject(version))version.params=expand(version.params);
    if(isObject(next.current))next.current.params=expand(next.current.params);
    if(migrated){if(next.current)next.current.concert=false;for(const preset of next.presets||[])for(const version of preset.versions||[])version.verified=false;}
    return next;
  }
  if(!isObject(document)||document.schema_version!==1)return document;
  if(!['pedalera-state','pedalera-presets'].includes(document.kind))return document;
  exactKeys(document,document.kind==='pedalera-state'?['schema_version','kind','revision','current','presets','history']:['schema_version','kind','presets'],'documento antiguo');
  const legacySpecs=Object.fromEntries(LEGACY_KEYS.map(key=>[key,{...specs[key]}]));
  legacySpecs.delay_mix.max=.65;
  const expand=values=>({...clone(defaults),...validateParams(values,legacySpecs)});
  const presets=validatePresets(document.presets,legacySpecs).map(preset=>({...preset,versions:preset.versions.map(version=>({...version,params:expand(version.params),verified:false}))}));
  const result={...clone(document),schema_version:2,presets};
  if(document.kind==='pedalera-state'){
    exactKeys(document.current,['params','preset_id','preset_version','concert'],'estado actual antiguo');
    boolean(document.current.concert,'concert');
    result.current={...clone(document.current),params:expand(document.current.params),concert:false};
  }
  return result;
}

export async function loadCatalog(url = './parameters.json') {
  const response = await fetch(url, {cache: 'no-cache'});
  if (!response.ok) throw new Error(`No se pudo cargar el catálogo (${response.status}).`);
  return decodeJSON(await response.text());
}

export class StateStore {
  constructor(catalog, options = {}) {
    exactKeys(catalog, ['schema_version', 'specs', 'defaults', 'factory', 'hierarchy'], 'catálogo');
    if (catalog.schema_version !== 2 || !isObject(catalog.specs) || ![97,116,148,149,155,157,161,164,170,171,172,173,175,179,188,189,192,201].includes(Object.keys(catalog.specs).length))
      throw new ValidationError('Catálogo de controles incompatible.');
    this.specs = clone(catalog.specs);
    this._factoryNames = new Map(catalog.factory.filter(p=>p.origin==='factory').map(p=>[p.id,p.name]));
    this.defaults = validateParams(catalog.defaults, this.specs);
    this.defaultHierarchy = validateHierarchy(catalog.hierarchy);
    this.key = options.key ?? 'pedalera-web-state-v1';
    this.beforeCommit = options.beforeCommit ?? null;
    this.recoveryWarning = null;
    this.persistenceWarning = null;
    this.persistence = 'memory';
    this._listeners = new Set(); this._undo = []; this._redo = []; this._previous = null; this._committing = false;
    this._document = {schema_version: 2, kind: 'pedalera-state', revision: 0,
      current: {params: clone(this.defaults), preset_id: null, preset_version: null, concert: false},
      presets: validatePresets(catalog.factory, this.specs), history: []};
    try {
      this._storage = Object.hasOwn(options, 'storage') ? options.storage : globalThis.localStorage;
      if (!this._storage) throw new Error('Almacenamiento no disponible.');
      const probe = `${this.key}:probe:${uuid()}`;
      this._storage.setItem(probe, '1'); this._storage.removeItem(probe);
      this.persistence = 'local';
    } catch (error) { this._useMemory(error); }
    if (this._storage) {
      let loaded = false;
      try {
        const raw = this._storage.getItem(this.key);
        if (raw !== null) { this._document = this._readDocument(raw); loaded = true; }
      } catch (error) { this.recoveryWarning = `Estado local inválido: ${error.message}`; }
      if (!loaded) {
        try {
          const backup = this._storage.getItem(`${this.key}:backup`);
          if (backup !== null) {
            this._document = this._readDocument(backup);
            this.recoveryWarning = 'Se recuperó la copia local de respaldo.';
          } else if (this.recoveryWarning) this.recoveryWarning += ' Se usaron valores de fábrica.';
        } catch { this.recoveryWarning = 'Estado y respaldo locales inválidos. Se usaron valores de fábrica.'; }
      }
      this._persist();
    }
  }
  _useMemory(error) {
    this._storage = null; this.persistence = 'memory';
    this.persistenceWarning = `Cambios sólo en memoria: no se guardan al cerrar o recargar. Exporta tus presets. ${error?.message ?? ''}`.trim();
  }
  _readDocument(raw){
    const document=decodeJSON(raw),migrated=document.schema_version===1;
    const result=this._validateDocument(migrateLegacy(document,this.defaults,this.specs));
    if(migrated)this.recoveryWarning='Presets actualizados al nuevo motor. Verifica de nuevo tus sonidos antes de activar modo concierto.';
    return result;
  }
  _validateDocument(document) {
    exactKeys(document, ['schema_version', 'kind', 'revision', 'current', 'presets', 'history'], 'estado');
    if (document.schema_version !== 2 || document.kind !== 'pedalera-state') throw new ValidationError('Estado incompatible.');
    integer(document.revision, 0, Number.MAX_SAFE_INTEGER, 'Revisión');
    exactKeys(document.current, ['params', 'preset_id', 'preset_version', 'concert'], 'estado actual');
    const current = {params: validateParams(document.current.params, this.specs), preset_id: document.current.preset_id,
      preset_version: document.current.preset_version, concert: boolean(document.current.concert, 'concert')};
    const presets = validatePresets(document.presets, this.specs);
    if (current.preset_id === null) {
      if (current.preset_version !== null) throw new ValidationError('Versión sin preset seleccionado.');
    } else if (typeof current.preset_id !== 'string' || !ID_PATTERN.test(current.preset_id) ||
       !presets.some(p => p.id === current.preset_id && p.versions.some(v => v.version === current.preset_version)))
      throw new ValidationError('El preset seleccionado no existe.');
    if (!Array.isArray(document.history) || document.history.length > MAX_HISTORY) throw new ValidationError('Historial inválido.');
    const history = document.history.map(event => {
      exactKeys(event, ['at', 'kind', 'reason', 'diff'], 'evento');
      text(event.at, 'Fecha', 50); text(event.kind, 'Tipo de evento', 40); text(event.reason, 'Motivo', 240);
      if (!isObject(event.diff)) throw new ValidationError('Diff de historial inválido.');
      for (const [key, pair] of Object.entries(event.diff)) {
        if (!Array.isArray(pair) || pair.length !== 2) throw new ValidationError('Diff de historial inválido.');
        validateParams({[key]: pair[0]}, this.specs, false); validateParams({[key]: pair[1]}, this.specs, false);
      }
      return clone(event);
    });
    return {schema_version: 2, kind: 'pedalera-state', revision: document.revision, current, presets, history};
  }
  _persist() {
    const raw = encodeJSON(this._validateDocument(this._document));
    if (!this._storage) return;
    try {
      const previous = this._storage.getItem(this.key);
      if (previous !== null) {
        try { this._validateDocument(decodeJSON(previous)); this._storage.setItem(`${this.key}:backup`, previous); }
        catch (error) { if (!(error instanceof ValidationError)) throw error; }
      }
      this._storage.setItem(this.key, raw);
    } catch (error) { if(globalThis.desktopBridge)throw error;this._useMemory(error); }
  }
  get params() { return clone(this._document.current.params); }
  get concert() { return this._document.current.concert; }
  get revision() { return this._document.revision; }
  get history() { return clone(this._document.history); }
  get canUndo() { return this._undo.length > 0; }
  get canRedo() { return this._redo.length > 0; }
  get presets() { return this.listPresets(); }
  get currentPreset() {
    const current = this._document.current;
    return current.preset_id === null ? null : this.getPreset(current.preset_id, current.preset_version);
  }
  snapshot() {
    return {params: this.params, concert: this.concert, revision: this.revision, history: this.history,
      presets: this.listPresets(), current_preset: this.currentPreset, can_undo: this.canUndo, can_redo: this.canRedo,
      recovery_warning: this.recoveryWarning, persistence: this.persistence, persistence_warning: this.persistenceWarning};
  }
  subscribe(listener) { this._listeners.add(listener); return () => this._listeners.delete(listener); }
  _emit() {
    for (const listener of this._listeners) {
      // A display failure cannot change an already accepted audio transaction.
      try { listener(this.snapshot()); } catch (error) { globalThis.console?.error('Error al actualizar la vista', error); }
    }
  }
  _presetName(preset) {
    return preset.origin==='factory' ? (this._factoryNames.get(preset.id)??preset.name) : preset.name;
  }
  _flatten(preset, entry) {
    const name=this._presetName(preset);
    const hierarchy=preset.hierarchy.song===preset.name ? {...preset.hierarchy,song:name} : preset.hierarchy;
    return clone({id: preset.id, name, hierarchy, origin: preset.origin,
      ...entry, versions: preset.versions.map(v => v.version)});
  }
  listPresets() { return this._document.presets.map(p => this._flatten(p, p.versions.at(-1))); }
  installReferencePresets(factory) {
    if (!this.recoveryWarning) this.refreshBenzaiOriginals(factory);
    const available = MAX_PRESETS - this._document.presets.length;
    if (this.recoveryWarning || !available) return 0;
    const existing = new Set(this._document.presets.map(p => p.id));
    // The Mic filter was distributed as an import before joining the acoustic factory bank.
    // Imports receive personal IDs. Their first version identifies the original sound after edits.
    const mic = factory.find(p => p.id === 'guitair-acoustic-aer-mic-filtro');
    const micImportNames = new Set([mic?.name,'AER Compact 60 IV · Filtro Mic de canal 2']);
    if (mic && this._document.presets.some(p => p.origin === 'user' &&
        (micImportNames.has(p.name) || micImportNames.has(p.hierarchy.song)) && equal(p.versions[0].params, mic.versions[0].params))) {
      existing.add(mic.id);
    }
    const missing = factory.filter(p => !existing.has(p.id) && p.versions.at(-1).params.amp_enabled &&
      p.versions.at(-1).params.amp_type >= 3);
    return this.installBundledPresets(missing.slice(0, available));
  }
  refreshBenzaiOriginals(factory) {
    // Gain, tone and input trim of the first published factory voicings.
    const originals = [
      [2,.55,0], [3.5,.52,-12], [5,.50,-18],
      [2,.5,0], [2.6,.5,0], [3,.5,0], [2.5,.5,0], [3,.5,0], [4,.5,0]
    ];
    const updates = [];
    for (const recipe of factory) {
      const next = recipe.versions.at(-1).params;
      const original = originals[next.amp_type - 16];
      if (!original) continue;
      const preset = this._document.presets.find(p => p.id === recipe.id && p.origin === 'factory');
      if (!preset || preset.versions.length !== 1) continue;
      const [gain, tone, trim] = original;
      const previous = {...this.defaults, amp_type:next.amp_type, amp_gain:gain,
        amp_enabled:true, amp_tone:tone, amp_level_db:-6, input_gain_db:trim, output_gain_db:-3,
        reference_cab_enabled:true, eq_enabled:false, cab_enabled:false};
      if (equal(preset.versions[0].params, previous) && !equal(next, previous)) updates.push([preset, next]);
    }
    if (updates.length) this._commit(() => {
      for (const [preset, params] of updates) preset.versions.push({
        version:preset.versions[0].version + 1, params:clone(params), verified:false, created_at:now()
      });
    }, 'factory-update', 'Actualizar amplificadores Benzai');
  }
  installBundledPresets(presets){
    const checked=validatePresets(presets,this.specs);
    if(checked.some(p=>p.origin!=='factory'||p.versions.some(v=>v.verified)))throw new ValidationError('Los sonidos incluidos deben ser de fábrica y no verificados.');
    const missing=checked.filter(p=>!this._document.presets.some(current=>current.id===p.id));
    if(!missing.length)return 0;
    if(this._document.presets.length+missing.length>MAX_PRESETS)throw new ValidationError('No hay espacio para los nuevos sonidos; exporta y organiza tu biblioteca.');
    return this._commit(()=>{this._document.presets.push(...clone(missing));return missing.length;},'factory-update','Añadir presets de fábrica');
  }
  _find(id, version = null) {
    if (typeof id !== 'string') throw new ValidationError('ID de preset inválido.');
    const preset = this._document.presets.find(p => p.id === id);
    if (!preset) throw new ValidationError('No existe ese preset.');
    if (version === null) return [preset, preset.versions.at(-1)];
    integer(version, 1, 2 ** 31 - 1, 'Versión');
    const entry = preset.versions.find(v => v.version === version);
    if (!entry) throw new ValidationError('No existe esa versión del preset.');
    return [preset, entry];
  }
  getPreset(id, version = null) { return this._flatten(...this._find(id, version)); }
  _checkRevision(expected) {
    if (expected !== null && (!Number.isSafeInteger(expected) || expected !== this.revision))
      throw new StaleState('El estado cambió desde la propuesta; vuelve a prepararla.');
  }

  _snapshotBoard(){
    const current=clone(this._document.current);
    if(this.board)current.board=validateBoard(this.board.read());
    return current;
  }
  _boardChange(board,verified=false){
    if(!board||!this.board)return null;
    const old=validateBoard(this.board.read());
    if(equal(old,board))return null;
    if(Boolean(old.rack)!==Boolean(board.rack))throw new ValidationError('La pedalera corresponde a otra edición.');
    if(this.concert&&!verified)throw new ConcertLocked('Modo concierto: verifica la pedalera antes de cargarla.');
    return clone(board);
  }
  _commit(operation, kind, reason, observe = false, board = null) {
    if (this._committing) throw new ValidationError('Transacción de estado en curso.');
    text(reason, 'Motivo', 240);
    const before = clone(this._document), previous = clone(this._previous), undo = clone(this._undo), redo = clone(this._redo);
    this._committing = true;
    let result;
    try {
      result = operation();
      this._document.revision = integer(this.revision + 1, 0, Number.MAX_SAFE_INTEGER, 'Revisión');
      const diff = this._diff(before.current.params, this._document.current.params);
      this._document.history.push({at: now(), kind, reason, diff});
      this._document.history = this._document.history.slice(-MAX_HISTORY);
      this._document = this._validateDocument(this._document);
      encodeJSON(this._document); // Size and schema validation happen before audio sees the candidate.
      const oldAudio = {params: clone(before.current.params), concert: before.current.concert};
      const newAudio = {params: this.params, concert: this.concert};
      if (!observe && this.beforeCommit && !equal(oldAudio, newAudio)) {
        const accepted = this.beforeCommit(clone(newAudio), clone(oldAudio),{kind,reason});
        if (accepted && typeof accepted.then === 'function') throw new ValidationError('beforeCommit debe ser síncrono.');
        if (accepted === false) throw new ValidationError('El motor rechazó el cambio de audio.');
      }
      if(board)this.board.write(board);
      // localStorage failure retains the real accepted audio state and visibly falls back to memory.
      this._persist();
    } catch (error) {
      this._document = before; this._previous = previous; this._undo = undo; this._redo = redo;
      throw error;
    } finally { this._committing = false; }
    this._emit();
    return clone(result);
  }
  _diff(old, next) {
    return Object.fromEntries(Object.keys(this.specs).filter(k => !equal(old[k], next[k])).map(k => [k, [clone(old[k]), clone(next[k])]]));
  }
  _concertCheck(next, verified = false, allowTempo = false) {
    if (!this.concert || equal(next, this.params)) return;
    const old = this.params;
    if(Object.keys(this.specs).some(k=>k.startsWith('master_eq31_')&&!equal(next[k],old[k])))throw new ConcertLocked('Modo concierto: el EQ maestro está bloqueado.');
    if (allowTempo && Object.keys(this.specs).every(k => ['bpm','tuner_enabled','tuner_reference_hz'].includes(k) || equal(next[k], old[k]))) return;
    if (!verified) throw new ConcertLocked('Modo concierto: sólo se permiten presets verificados en prueba de sonido.');
    if (['order', 'bypass', 'polarity'].some(k => !equal(next[k], old[k])))
      throw new ConcertLocked('Modo concierto: orden, bypass y polaridad están bloqueados.');
    if (['input_gain_db', 'output_gain_db', 'comp_makeup_db', 'solo_boost_db', 'loop_level','ir_gain_db'].some(k => next[k] > old[k]))
      throw new ConcertLocked('Modo concierto: no se permiten incrementos de ganancia o boost.');
  }
  previewChanges(changes) { return validateParams({...this.params, ...validateParams(changes, this.specs, false)}, this.specs); }
  apply(changes, reason = 'Ajuste manual', verified = false, expectedRevision = null) {
    this._checkRevision(expectedRevision); boolean(verified, 'verified');
    const next = this.previewChanges(changes); this._concertCheck(next, verified, true);
    const diff = this._diff(this.params, next);
    if (Object.keys(diff).length === 0) return {};
    return this._commit(() => {
      this._undo.push(clone(this._document.current)); this._undo = this._undo.slice(-64); this._redo = [];
      this._document.current.params = next;
      return diff;
    }, 'parameters', reason);
  }
  _navigate(sourceName, targetName, kind) {
    const source = this[sourceName];
    if (!source.length) return false;
    const restored = this._restoredCurrent(source.at(-1)); this._concertCheck(restored.params);
    const current = source.at(-1).board?this._snapshotBoard():clone(this._document.current);
    const board=this._boardChange(restored.board);delete restored.board;restored.concert = this.concert;
    return this._commit(() => {
      this._document.current = restored; this[sourceName].pop(); this[targetName].push(current);
      this[targetName] = this[targetName].slice(-64); return true;
    }, kind, kind,false,board);
  }
  undo() { return this._navigate('_undo', '_redo', 'Deshacer'); }
  redo() { return this._navigate('_redo', '_undo', 'Rehacer'); }
  _restoredCurrent(saved) {
    const restored = clone(saved);
    // The sound snapshot outlives the 16-version library retention window.
    if (restored.preset_id && !this._document.presets.some(p => p.id === restored.preset_id &&
        p.versions.some(v => v.version === restored.preset_version))) {
      restored.preset_id = null; restored.preset_version = null;
    }
    return restored;
  }
  savePreset(name, hierarchy = null, options = {}) {
    const {verified = false, presetId = null, expectedRevision = null} = options;
    this._checkRevision(expectedRevision); name = text(name, 'Nombre');
    hierarchy = validateHierarchy(hierarchy === null ? this.defaultHierarchy : hierarchy); boolean(verified, 'verified');
    if (this.concert && verified) throw new ConcertLocked('Verifica los presets fuera del modo concierto.');
    let preset = null;
    if (presetId !== null) {
      [preset] = this._find(presetId);
      if (preset.origin === 'factory') throw new ValidationError('Guarda una copia de usuario para modificar un preset de fábrica.');
    } else preset = this._document.presets.find(p => p.origin === 'user' && p.name === name && equal(p.hierarchy, hierarchy));
    if (!preset && this._document.presets.length >= MAX_PRESETS) throw new ValidationError('Biblioteca llena; exporta y organiza tus presets.');
    return this._commit(() => {
      if (!preset) { preset = {id: uuid(), name, hierarchy, origin: 'user', versions: []}; this._document.presets.push(preset); }
      const version = preset.versions.length ? preset.versions.at(-1).version + 1 : 1;
      integer(version, 1, 2 ** 31 - 1, 'Versión');
      const entry = {version, params: this.params, verified, created_at: now()};
      if(this.board)entry.board=validateBoard(this.board.read());
      preset.name = name; preset.hierarchy = hierarchy; preset.versions.push(entry); preset.versions = preset.versions.slice(-MAX_VERSIONS);
      this._document.current.preset_id = preset.id; this._document.current.preset_version = version;
      return this._flatten(preset, entry);
    }, 'save', `Guardar: ${name}`);
  }
  markVerified(id, version = null, verified = true) {
    if (this.concert) throw new ConcertLocked('Verifica los presets fuera del modo concierto.');
    boolean(verified, 'verified'); const [preset, entry] = this._find(id, version);
    return this._commit(() => { entry.verified = verified; return this._flatten(preset, entry); }, 'verify', `Prueba de sonido: ${this._presetName(preset)}`);
  }
  loadPreset(id, version = null, expectedRevision = null) {
    this._checkRevision(expectedRevision);
    const [preset, entry] = this._find(id, version);
    const merged={...clone(entry.params),...Object.fromEntries(Object.entries(this.params).filter(([k])=>k.startsWith('master_eq31_')))};this._concertCheck(merged, entry.verified);
    return this._commit(() => {
      this._previous = this._snapshotBoard(); this._undo.push(clone(this._previous));
      this._undo = this._undo.slice(-64); this._redo = [];
      Object.assign(this._document.current, {params: merged, preset_id: preset.id, preset_version: entry.version});
      return this.params;
    }, 'load', `Cargar: ${this._presetName(preset)}`,false,this._boardChange(entry.board,entry.verified));
  }
  previewPrevious() {
    if (!this._previous) throw new ValidationError('Todavía no hay un preset anterior en esta sesión.');
    return clone(this._previous.params);
  }
  previousPreset(expectedRevision = null) {
    this._checkRevision(expectedRevision); this.previewPrevious();
    const restored = this._restoredCurrent(this._previous); let verified = false;
    if (restored.preset_id) {
      const entry = this.getPreset(restored.preset_id, restored.preset_version);
      verified = entry.verified && equal(entry.params, restored.params) && (!restored.board||!!entry.board&&equal(entry.board,restored.board));
    }
    this._concertCheck(restored.params, verified); restored.concert = this.concert;
    const board=this._boardChange(restored.board,verified);delete restored.board;
    return this._commit(() => {
      this._previous = this._snapshotBoard(); this._undo.push(clone(this._previous));
      this._undo = this._undo.slice(-64); this._redo = []; this._document.current = restored;
      return this.params;
    }, 'previous', 'Preset anterior',false,board);
  }
  setConcert(enabled) {
    boolean(enabled, 'El modo concierto');
    if (enabled === this.concert) return;
    return this._commit(() => { this._document.current.concert = enabled; return enabled; }, 'concert', enabled ? 'Activar modo concierto' : 'Desactivar modo concierto');
  }
  exportPresets() { return {schema_version: 2, kind: 'pedalera-presets', presets: clone(this._document.presets)}; }
  importPresets(source) {
    const decoded = typeof source === 'string' ? decodeJSON(source) : decodeJSON(encodeJSON(source));
    const document=migrateLegacy(decoded,this.defaults,this.specs);
    exactKeys(document, ['schema_version', 'kind', 'presets'], 'exportación');
    if (document.schema_version !== 2 || document.kind !== 'pedalera-presets') throw new ValidationError('Formato o versión de exportación incompatible.');
    const imported = validatePresets(document.presets, this.specs);
    if (this._document.presets.length + imported.length > MAX_PRESETS) throw new ValidationError('La importación excede el máximo de presets.');
    for (const preset of imported) {
      preset.id = uuid(); preset.origin = 'user';
      for (const version of preset.versions) version.verified = false;
    }
    return this._commit(() => { this._document.presets.push(...imported); return imported.length; }, 'import', `Importar ${imported.length} presets`);
  }
  reconcileRuntime(params, concert) {
    const values = validateParams(params, this.specs); boolean(concert, 'concert');
    if (equal(values, this.params) && concert === this.concert) return;
    return this._commit(() => {
      Object.assign(this._document.current, {params: values, concert, preset_id: null, preset_version: null});
      this._undo = []; this._redo = []; this._previous = null; return this.params;
    }, 'runtime', 'Estado real recuperado del motor', true);
  }
}

const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/gu, '').toLocaleLowerCase('es')
  .replace(/^[ .!¡?¿\t\r\n]+|[ .!¡?¿\t\r\n]+$/gu, '').replace(/\s+/gu, ' ')
  .replace(/^por favor[, ]+/u, '').replace(/[, ]+por favor$/u, '');

export class RuleAssistant {
  constructor(store) { this.store = store; this._pending = new Map(); }
  static examples() {
    return ['Más cuerpo', 'Menos brillo', 'Chorus sutil', 'Prepara un solo con delay de corchea con puntillo',
      'Reduce el feedback del delay', 'Guarda este sonido como Balada Acústica', 'Vuelve al preset anterior'];
  }
  propose(input, bpm = null) {
    if (typeof input !== 'string' || !input.trim() || input.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(input))
      throw new UnsupportedCommand('Escribe una instrucción de 1 a 500 caracteres sin controles.');
    const command = input.trim(), normalized = normalize(command), state = this.store.snapshot(), current = state.params;
    let changes = {}, action = 'parameters', saveName = null, description;
    const bounded = (key, value) => Math.round(Math.max(this.store.specs[key].min, Math.min(this.store.specs[key].max, value)) * 1e6) / 1e6;
    if (/^(?:(?:dame|quiero|necesito|ponme) )?mas cuerpo$/u.test(normalized)) {
      changes = {eq_enabled: true, low_db: bounded('low_db', current.low_db + 1.5), mid_db: bounded('mid_db', current.mid_db + 0.5)};
      description = 'Más cuerpo: graves +1,5 dB y medios +0,5 dB, dentro de los límites del EQ.';
    } else if (/^(?:(?:dame|quiero|necesito) )?menos brillo$/u.test(normalized) || /^(?:quitame|quita|reduce|baja) (?:un poco de |el )?brillo$/u.test(normalized)) {
      changes = {eq_enabled: true, high_db: bounded('high_db', current.high_db - 1.5)};
      description = 'Menos brillo: agudos −1,5 dB, dentro de los límites del EQ.';
    } else if (/^(?:(?:quiero|dame|pon|ponme) (?:un )?)?chorus (?:muy )?sutil$/u.test(normalized)) {
      changes = {mod_enabled: true, mod_type: 0, mod_mix: 0.1, mod_rate_hz: 0.65, mod_depth_ms: 3, mod_feedback: 0};
      description = 'Chorus sutil: mezcla 10 %, velocidad 0,65 Hz y profundidad 3 ms.';
    } else if (/^prepara (?:un )?solo con delay (?:de )?corchea (?:con )?puntillo$/u.test(normalized)) {
      const tempo = bpm === null ? current.bpm : bpm;
      if (typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo < 30 || tempo > 300)
        throw new ValidationError('El tempo debe ser finito y estar entre 30 y 300 BPM.');
      const ms = Math.round(60000 * 0.75 / tempo * 1e6) / 1e6;
      changes = {bpm: tempo, delay_sync: true, delay_beats: 0.75, delay_ms: ms, solo_presence_db: 2, solo_delay_mix: 0.22};
      description = `Preparar SOLO: corchea con puntillo a ${tempo} BPM (${ms} ms), presencia +2 dB y delay 22 %. El pedal SOLO activa la configuración; su ganancia no aumenta en esta propuesta.`;
    } else if (/^(?:reduce|baja|disminuye) (?:el )?feedback(?: del delay)?$/u.test(normalized)) {
      changes = {delay_feedback: bounded('delay_feedback', current.delay_feedback - 0.1)};
      description = 'Reducir el feedback del delay en 0,10; el tiempo de repetición se conserva.';
    } else if (/^(?:vuelve al |volver al |carga el )?preset anterior$/u.test(normalized)) {
      action = 'previous'; changes = this.store.previewPrevious();
      description = 'Recuperar exactamente el sonido anterior de esta sesión.';
    } else if (/^(?:activa|activar|enciende|encender|desactiva|desactivar|apaga|apagar) (?:el |la )?(delay|reverb|compresor|ecualizador|chorus|flanger|phaser|tremolo|metronomo|bypass)$/u.test(normalized)) {
      const parts=/^(activa|activar|enciende|encender|desactiva|desactivar|apaga|apagar) (?:el |la )?(.+)$/.exec(normalized),enabled=/^(activa|activar|enciende|encender)$/.test(parts[1]);
      const keys={delay:'delay_enabled',reverb:'reverb_enabled',compresor:'comp_enabled',ecualizador:'eq_enabled',metronomo:'metro_enabled',bypass:'bypass'};
      if(Object.hasOwn(keys,parts[2]))changes={[keys[parts[2]]]:enabled};
      else {changes={mod_enabled:enabled};if(enabled)changes.mod_type=['chorus','flanger','phaser','tremolo'].indexOf(parts[2]);}
      description=`${enabled?'Activar':'Desactivar'} ${parts[2]}.`;
    } else if (/^(mas|menos) (reverb|delay)$/u.test(normalized)) {
      const [,direction,effect]=/^(mas|menos) (reverb|delay)$/.exec(normalized),key=effect+'_mix';
      changes={[key]:bounded(key,current[key]+(direction==='mas'?.05:-.05))};
      description=`${direction==='mas'?'Subir':'Bajar'} mezcla de ${effect} en 5 puntos porcentuales.`;
    } else if (/^(?:pon|poner|ajusta|ajustar) (?:el )?tempo (?:a )?\d{2,3}(?: bpm)?$/u.test(normalized)) {
      const tempo=Number(normalized.match(/\d+/)[0]);if(tempo<30||tempo>300)throw new ValidationError('Tempo válido: 30–300 BPM.');
      changes={bpm:tempo};description=`Tempo ${tempo} BPM.`;
    } else if (/^(?:guarda|guardar) /u.test(normalized)) {
      const match = /^(?:por favor[, ]+)?(?:guarda|guardar)\s+(?:(?:este|el)\s+sonido\s+)?(?:como\s+)?(.+?)(?:[, ]+por favor)?[.!]?$/iu.exec(command);
      if (!match) throw new UnsupportedCommand('Usa: Guarda este sonido como Nombre del preset.');
      saveName = text(match[1].trim().replace(/^["'“”]+|["'“”]+$/gu, '').trim(), 'Nombre');
      action = 'save'; description = `Guardar el sonido actual como «${saveName}» sin marcarlo verificado.`;
    } else if (/^(?:ajusta|pon|fija)\s+.+?\s+a\s+.+$/iu.test(command)) {
      const [,requested,raw]=/^(?:ajusta|pon|fija)\s+(.+?)\s+a\s+(.+)$/iu.exec(command);
      const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
      const matches=Object.entries(this.store.specs).filter(([id,s])=>
        plain(id)===plain(requested)||plain(String(s.label||id))===plain(requested));
      if(matches.length!==1)throw new UnsupportedCommand('Usa el identificador exacto del control de la pedalera.');
      const [key,spec]=matches[0];
      const setting=plain(raw);
      let value;
      if(spec.kind==='boolean'){
        if(!['on','off','activo','inactivo','si','no','1','0'].includes(setting))throw new ValidationError('Usa activo o inactivo.');
        value=['on','activo','si','1'].includes(setting);
      }else if(spec.kind==='order'){
        value=setting.split(/[,\s]+/).map(Number);
      }else{
        const index=(spec.choices||[]).findIndex(v=>plain(String(v))===setting);
        if(index>=0)value=spec.choice_ids?.[index]??index;
        else{
          if(!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(setting))throw new ValidationError('Indica un valor numérico o una opción del control.');
          value=Number(setting.replace(',','.'));
        }
      }
      changes={[key]:value};description=key+' → '+String(value);
    } else throw new UnsupportedCommand(`Instrucción fuera de las reglas locales. Ejemplos: ${RuleAssistant.examples().join('; ')}.`);
    validateParams(changes, this.store.specs, false);
    const diff = this.store._diff(current, {...current, ...changes});
    changes = Object.fromEntries(Object.entries(diff).map(([k, pair]) => [k, clone(pair[1])]));
    const blocked = state.concert && action !== 'save' && Object.keys(diff).length ?
      'Modo concierto: las propuestas de reglas no están verificadas; prepara y verifica fuera del concierto.' : null;
    const proposal = {id: uuid(), revision: state.revision, command, description, action, changes, diff, save_name: saveName,
      requires_approval: true, blocked_reason: blocked, engine: 'Reglas locales; sin modelo de IA. La entrada de voz se transcribe por separado'};
    for (const [id, value] of this._pending) if (value.revision !== state.revision) this._pending.delete(id);
    this._pending.set(proposal.id, clone(proposal));
    while (this._pending.size > 32) this._pending.delete(this._pending.keys().next().value);
    return clone(proposal);
  }
  approve(proposal) {
    const id = typeof proposal === 'string' ? proposal : proposal?.id;
    const pending = this._pending.get(id); this._pending.delete(id);
    if (!pending) throw new ApprovalRequired('La propuesta ya se consumió, se rechazó o no existe.');
    this.store._checkRevision(pending.revision);
    if (pending.blocked_reason) throw new ConcertLocked(pending.blocked_reason);
    if (pending.action === 'save') return this.store.savePreset(pending.save_name, null, {expectedRevision: pending.revision});
    if (pending.action === 'previous') return this.store.previousPreset(pending.revision);
    return this.store.apply(pending.changes, `Regla aprobada: ${pending.command}`.slice(0, 240), false, pending.revision);
  }
  reject(proposal) { return this._pending.delete(typeof proposal === 'string' ? proposal : proposal?.id); }
}
