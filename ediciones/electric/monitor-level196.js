// Incremento RMS por ampli y combinación en nueve fragmentos de DI a 48 kHz.
// Bits 1, 2, 4, 8 = Overdrive, Distorsión, Fuzz, Metal. Solo se atenúa.
// La corrección se aplica tras el ampli con la rampa del monitor.
const corrections={
  4: [0, 2.3, 8.17, 9.66, 5.98, 8.09, 9.01, 9.92, 4.79, 7.27, 8.33, 9.63, 2.83, 5.46, 6.3, 7.93],
  5: [0, 0, 1.36, 2.3, 0.61, 1.98, 2.66, 3.3, 0.91, 1.17, 1.91, 2.43, 0.46, 1.08, 1.33, 1.56],
  7: [0, 0, 0, 0.38, 0, 0, 0, 0, 0.5, 0.08, 0.57, 0.56, 0.16, 0.44, 0.52, 0.22],
  0: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.04, 0, 0, 0],
  16: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.02, 0, 0, 0],
  17: [0, 0.11, 0.37, 1.0, 0, 0, 0, 0, 1.04, 0.73, 1.2, 1.22, 0.9, 1.08, 1.15, 0.89],
  18: [0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0.12, 0.17, 0.26, 0.26, 0.62, 0.55, 0.41],
  26: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.44, 0, 0, 0],
  27: [0, 0, 0, 0.65, 0, 0, 0, 0, 0.65, 0.28, 0.66, 0.69, 0.37, 0.64, 0.66, 0.41],
}
export function monitorLevel(p,mask){
  if(!p.amp_enabled||p.bypass)return 1
  const db=corrections[p.amp_type]?.[mask&15]??0
  return 2*10**(-db/20)
}
