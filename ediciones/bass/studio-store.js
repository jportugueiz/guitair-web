// Almacén local (IndexedDB) compartido por la pedalera y el estudio: tomas grabadas, audio y la sesión del estudio. Nada sale del equipo.
const DB = 'guitair-studio', VER = 2;
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['takes', 'projects']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(stores, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => { const t = d.transaction(stores, mode); let out; try { Promise.resolve(fn(t)).then(v => out = v, error => { try { t.abort(); } catch {} rej(error); }); } catch (error) { t.abort(); d.close(); rej(error); return; } t.oncomplete = () => { d.close(); res(out); }; t.onerror = () => { d.close(); rej(t.error || new Error('Error de almacenamiento local.')); }; t.onabort = () => { d.close(); rej(t.error || new Error('Sin espacio de almacenamiento local.')); }; });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('guitair-studio') : null;
export async function saveTake(meta, tracks) {
  const id = meta.id || ('t' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const info = { ...meta, id, tracks: tracks.map((t, i) => ({ name: t.name, channels: t.channels.length, key: id + ':' + i })), frames: tracks[0].channels[0].length };
  await tx(['takes', 'audio'], 'readwrite', t => { t.objectStore('takes').put(info); tracks.forEach((tr, i) => t.objectStore('audio').put(tr.channels, id + ':' + i)); });
  channel?.postMessage({ type: 'take', id });
  return info;
}
export async function listTakes() { return (await tx(['takes'], 'readonly', t => req(t.objectStore('takes').getAll()))).sort((a, b) => (b.created || 0) - (a.created || 0)); }
export async function loadAudio(key) { return tx(['audio'], 'readonly', t => req(t.objectStore('audio').get(key))); }
export async function saveAudio(key, channels) { return tx(['audio'], 'readwrite', t => { t.objectStore('audio').put(channels, key); }); }
export async function deleteTake(info) { await tx(['takes', 'audio'], 'readwrite', t => { t.objectStore('takes').delete(info.id); info.tracks.forEach(k => t.objectStore('audio').delete(k.key)); }); channel?.postMessage({ type: 'deleted', id: info.id }); }
export async function saveProject(p) { return tx(['projects'], 'readwrite', t => { t.objectStore('projects').put(p); }); }
export async function loadProject(id = 'current') { return tx(['projects'], 'readonly', t => req(t.objectStore('projects').get(id))); }
export async function deleteAudio(keys) { return tx(['audio'], 'readwrite', t => { for (const k of keys) t.objectStore('audio').delete(k); }); }
export async function audioKeys(prefix) { return tx(['audio'], 'readonly', t => req(t.objectStore('audio').getAllKeys())).then(ks => ks.filter(k => String(k).startsWith(prefix))); }

// Commit the session and every new buffer together, never a dangling clip reference.
export function saveSession(project, audio) {
  return tx(['audio', 'projects'], 'readwrite', t => {
    for (const [key, channels] of audio) t.objectStore('audio').put(channels, key);
    t.objectStore('projects').put(project);
  });
}
