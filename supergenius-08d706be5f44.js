import {SuperGenius} from './reader-413321d62fa5.js';
import data, {serialized,expectedHash} from './data-1fd2c9dd9988.js';

export async function createSuperGenius(){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(serialized));
  const actual=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==expectedHash)throw new Error('Super Genius: la copia integrada no supera la comprobación de integridad.');
  const reader=new SuperGenius(data);
  return {version:reader.version,normalize:text=>reader.normalizar(text),query(text){
    if(typeof text!=='string'||!text.trim()||text.length>500)throw new Error('Escribe una consulta de 1 a 500 caracteres.');
    return reader.buscar(text,3).map(hit=>({...hit,text:reader.temas.find(t=>t.clave===hit.clave&&t.archivo===hit.archivo)?.texto||'',authority:'Referencia técnica; no autoriza cambios ni certifica funciones de GuitAIr'}));
  }};
}
