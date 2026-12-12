// Plugins VST3 de Windows (solo en la app de escritorio): procesan clips sin conexión, como AudioSuite.
// El plugin corre en un proceso aparte (guitair-vst3-host.exe); su interfaz se abre en una ventana propia.
let token;
let desk;
export function isDesktop() {
  if (desk) return desk;
  const now = () => { try { return !!(window.pywebview || window.opener?.desktopBridge || window.opener?.guitairDesktop || /[?&]desktop=1/.test(location.search)); } catch { return false; } };
  return desk = now() ? Promise.resolve(true) : new Promise(ok => { const t = setTimeout(() => ok(now()), 700); addEventListener('pywebviewready', () => { clearTimeout(t); ok(true); }, { once: true }); });
}
export async function desktopToken() {
  if (token !== undefined) return token;
  // Solo la app de escritorio (pywebview) tiene /desktop: en la web no se consulta (evita errores 404 en la consola).
  if (!(await isDesktop())) return (token = null);
  try { const r = await fetch('/desktop/bootstrap', { cache: 'no-store' }); token = r.ok ? (await r.json()).token || null : null; } catch { token = null; }
  return token;
}
async function rpc(method, args) {
  const t = await desktopToken(); if (!t) throw new Error('Los plugins VST3 funcionan en la app de escritorio de GuitAIr.');
  const r = await fetch('/desktop/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Guitair-Desktop': t }, body: JSON.stringify({ method, args }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error del plugin'); return j.result;
}
let listCache = null;
export async function vst3List(refresh = false) { if (!refresh && listCache) return listCache; listCache = await rpc('vst3_plugins', { refresh }); return listCache; }
export const vst3Editor = (id, state) => rpc('vst3_editor', { id, state: state || '' });
export async function vst3Render(id, state, wavBlob) {
  const t = await desktopToken(); let key = '';
  if (state) key = (await rpc('vst3_state_put', { state })).key;
  const r = await fetch(`/desktop/vst3-render?id=${encodeURIComponent(id)}&key=${key}`, { method: 'POST', headers: { 'X-Guitair-Desktop': t, 'Content-Type': 'audio/wav' }, body: wavBlob });
  if (!r.ok) { let m = 'El plugin no pudo procesar el clip.'; try { m = (await r.json()).error || m; } catch { } throw new Error(m); }
  return r.arrayBuffer();
}
