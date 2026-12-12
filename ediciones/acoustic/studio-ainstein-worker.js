// Medición del programa (LUFS, LRA, pico verdadero, mono y espectro) fuera del hilo de la interfaz, como el
// pico-archivo-worker de BENZAI: un render largo no congela el estudio mientras AInstein mide.
import { medirPrograma } from './studio-ainstein-core.js?v=ainstein-1';
self.onmessage = ({ data }) => {
  try { self.postMessage({ id: data.id, medida: medirPrograma(data.chs, data.hz) }); }
  catch (e) { self.postMessage({ id: data.id, error: e.message }); }
};
