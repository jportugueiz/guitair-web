// Calibración central del panel para los tres presets R04 sin efectos.
// Se aplica a la plantilla antes de leer la sesión del músico.
const centers = new Map([
  ['guitair-electric-r04-26', [26, 4.3]],
  ['guitair-electric-r04-27', [27, 6.5]],
  ['guitair-bass-r04-28', [28, 6.5]]
])
export function centerFactory(bootstrap) {
  const doc = bootstrap.document
  const isTemplate = doc?.revision === 0 && !doc.current?.concert && !doc.history?.length
  for (const list of [bootstrap.catalog.factory, isTemplate ? doc.presets : []]) {
    for (const preset of list) {
      const entry = centers.get(preset.id)
      if (!entry || preset.origin !== 'factory' || preset.versions.length !== 1) continue
      const params = preset.versions[0].params
      if (params.amp_type !== entry[0] || params.amp_level_db !== 0) continue
      const initial = isTemplate && list === doc.presets && doc.current.preset_id === preset.id &&
        Object.keys(params).every(k => JSON.stringify(params[k]) === JSON.stringify(doc.current.params[k]))
      const patch = {amp_level_db: -9, amp_tone: .5, amp_gain: entry[1]}
      Object.assign(params,patch)
      if (initial) Object.assign(doc.current.params,patch)
    }
  }
}
