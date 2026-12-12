import { ENGINEERING_LESSONS, ENGINEERING_SOURCES, SCHOOL_VERSION, retrieveEngineeringKnowledge } from './vendor/ainstein/ainstein_escuela.js';
import { loadPedalLibrary } from './ainstein-library.js?v=tone-2';
import { RuleAssistant } from './state.js?v=web-studio-18';

const school = 'Ingeniería de audio';
const prefix = 'ainstein Escuela/';
const sources = new Map(ENGINEERING_SOURCES.map(source => [source.id, source]));
const lessons = new Map(ENGINEERING_LESSONS.map(item => [prefix + item.id, item]));

function result(item) {
  return {
    clave: prefix + item.id, titulo: item.title, category: school,
    text: [item.principle, item.formula, item.practical].filter(Boolean).join('\n'),
    archivo: 'Benzai Audio · Escuela AInstein ' + SCHOOL_VERSION,
    authority: 'Conocimiento de ingeniería', sources: item.sources.map(id => sources.get(id)).filter(Boolean),
  };
}

export class AInsteinPedalera {
  constructor(store) {
    this.actions = new RuleAssistant(store);
  }
  propose(text, bpm) { return this.actions.propose(text, bpm); }
  approve(proposal) { return this.actions.approve(proposal); }
  reject(proposal) { return this.actions.reject(proposal); }

  async learn(context) {
    this.library = await loadPedalLibrary(context);
    this.version = SCHOOL_VERSION;
    this.knowledgeVersion = this.library.knowledgeVersion;
    this.categories = [...this.library.categories, school];
    this.stats = {...this.library.stats, topics: this.library.stats.topics + lessons.size};
    return this;
  }
  topics(category = '') {
    const inherited = category === school ? [] : this.library.topics(category);
    return !category || category === school ? [...inherited, ...Array.from(lessons, ([id, item]) => ({id, title:item.title, category:school}))] : inherited;
  }
  read(id) { return lessons.has(id) ? result(lessons.get(id)) : this.library.read(id); }
  inspect() { return this.library.inspect(); }
  normalize(text) { return this.library.normalize(text); }
  lookupTerm(term) { return this.library.lookupTerm(term); }
  query(text, {category = ''} = {}) {
    if (typeof text !== 'string' || !text.trim() || text.length > 500) throw new Error('Escribe una consulta de 1 a 500 caracteres.');
    const matches = category === school ? [] : this.library.query(text, {category});
    if (category && category !== school || matches.some(hit => hit.clave === 'estado_actual')) return matches;
    return [...matches, ...retrieveEngineeringKnowledge(text).map(result)];
  }
}
