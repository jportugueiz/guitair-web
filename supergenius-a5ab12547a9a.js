import {SuperGenius} from './reader-413321d62fa5.js';
import data, {serialized,expectedHash} from './data-1fd2c9dd9988.js';
import curriculum, {serialized as lessonText,expectedHash as lessonHash} from './guitair-knowledge-e5ff261eb5d1.js';

export async function createSuperGenius({getContext=null}={}){
  async function verify(text,hash){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  const actual=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==hash)throw new Error('Super Genius: la copia integrada no supera la comprobación de integridad.');
  }
  await Promise.all([verify(serialized,expectedHash),verify(lessonText,lessonHash)]);
  const reader=new SuperGenius(data);
  const owned=new SuperGenius({version:curriculum.version,glosario:data.glosario,saber:Object.fromEntries(curriculum.topics.map(t=>[t.id+'.md',`## ${t.id} | ${t.title} | ${t.keywords}\n${t.text}`]))});
  const byId=new Map(curriculum.topics.map(t=>[t.id,t]));
  const result=t=>({clave:t.id,titulo:t.title,archivo:t.origin,text:t.text,category:t.category,sources:structuredClone(t.sources),authority:t.category==='Controles'||t.category==='GuitAIr'?'Implementación de GuitAIr; consultar no modifica audio':'Referencia didáctica; no implica que el efecto esté implementado'});
  const clean=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/^[¿¡]\s*|\s*[?.!]+$/g,'');
  return {version:reader.version,knowledgeVersion:curriculum.version,stats:{topics:byId.size,terms:curriculum.lexicon?.length||0,parameters:curriculum.topics.filter(t=>t.parameter).length,reviewed:curriculum.reviewed},
    categories:[...new Set(curriculum.topics.map(t=>t.category))],
    topics(category=''){return curriculum.topics.filter(t=>!category||t.category===category).map(t=>({id:t.id,title:t.title,category:t.category}));},
    lookupTerm(term){return (curriculum.lexicon||[]).filter(t=>[t.es,t.en,...t.aliases].some(alias=>clean(alias)===clean(term))).map(t=>result(byId.get(t.id)));},
    read(id){const t=byId.get(id);if(!t)throw new Error('Tema no encontrado.');return result(t);},
    inspect(){
      if(!getContext)throw new Error('No hay contexto de una pedalera conectada a esta vista.');
      const c=getContext(),p=c.params||{},names=['EQ','Compresor','Modulación','Delay','Reverb'];
      const lines=[`Audio: ${c.running?'iniciado':'detenido'}. Fuente: ${c.demo?'demo':'entrada seleccionada'}.`,`Preset: ${c.preset||'sin preset seleccionado'}. Sección: ${c.section||'sin sección seleccionada'}.`,`Modo concierto: ${c.concert?'activo':'apagado'}. Bypass: ${p.bypass?'activo':'apagado'}. SOLO: ${c.solo?'activo':'apagado'}.`,
        `Cadena: ${(p.order||[]).map(i=>names[i]).join(' → ')}.`,...curriculum.topics.filter(t=>t.parameter&&Object.hasOwn(p,t.parameter)).map(t=>`${t.title} (${t.parameter}): ${JSON.stringify(p[t.parameter])} ${t.spec.unit}.`),
        'Lectura de controles, no diagnóstico acústico. No he escuchado ni medido tu guitarra.'];
      return {clave:'estado_actual',titulo:'Estado actual de GuitAIr',archivo:'Estado local en este instante',text:lines.join('\n'),category:'GuitAIr',sources:[],authority:'Sólo lectura; sin cambios'};
    },
    normalize:text=>reader.normalizar(text),query(text,{category=''}={}){
    if(typeof text!=='string'||!text.trim()||text.length>500)throw new Error('Escribe una consulta de 1 a 500 caracteres.');
    if(getContext&&/^(?:(?:cual es |como esta |muestra |ver )?(?:el )?(?:estado actual|estado de la pedalera|sonido actual)|que tengo activo|que efectos tengo activos|en que seccion estoy)[?.!]*$/u.test(clean(text).trim()))return [this.inspect()];
    const explicit=curriculum.topics.filter(t=>t.parameter&&new RegExp(`(^|[^a-z0-9_])${t.parameter}($|[^a-z0-9_])`).test(clean(text))&&(!category||t.category===category));
    if(explicit.length)return explicit.slice(0,3).map(result);
    if(category==='General')return reader.buscar(text,3).map(hit=>({...hit,text:reader.temas.find(t=>t.clave===hit.clave&&t.archivo===hit.archivo)?.texto||'',sources:[],category:'General',authority:'Referencia del snapshot original; no describe funciones de GuitAIr'}));
    // Scope to the owned curriculum: another console's capabilities must never masquerade as this app.
    const query=text.replace(/\bguitair\b/ig,'').replace(/\bir\s+(?=a(?:l| la)?\b)/ig,'');
    const hits=owned.buscar(query,byId.size).filter(h=>!category||byId.get(h.clave).category===category);
    return hits.filter(h=>h.puntaje>=hits[0].puntaje*.55).slice(0,3).map(h=>result(byId.get(h.clave)));
  }};
}
