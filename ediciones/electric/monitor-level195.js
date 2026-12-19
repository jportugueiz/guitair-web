// RMS energy ratios on nine separate 2 s DI passages, 48 kHz, centered pedals.
// Post-amp only. Never alter the distortion circuit or normalize the performance.
const corrections={
  4:{2:7.83,4:5.49,6:8.48},
  5:{2:1.81,4:1.09,6:3.09}
}
export function monitorLevel(p,mask){
  if(!p.amp_enabled||p.bypass)return 1
  const db=corrections[p.amp_type]?.[mask&15]??0
  return 2*10**(-db/20)
}
