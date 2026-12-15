// Fixed stereo gain on the exported copy only. Internal snapshots stay lossless.
export function prepareLoopExport(record, protect = true) {
  const {samples} = record
  let peak = 0
  for (let i=0; i<samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]))
  if (!Number.isFinite(peak)) throw new Error('El loop contiene muestras inválidas.')
  if (peak <= 1 || !protect) return {record, peak, gain:1}
  const gain = 10 ** (-1/20) / peak
  const copy = new Float32Array(samples.length)
  for (let i=0; i<samples.length; i++) copy[i] = samples[i] * gain
  return {record:{...record,samples:copy}, peak, gain}
}
