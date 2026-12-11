// Benzai 2030 product portraits. The two alternative voicings share their cabinet.
const models = {
  0: ['clean','clean','Clean','#38d4ff'],
  26: ['dynamic-e2','dynamic-drive','Dynamic Drive E2','#38d4ff'],
  27: ['dynamic-e4m','dynamic-drive','Dynamic Drive E4m','#38d4ff'],
  28: ['solid-core','solid-core','Solid Core','#ad87ef'],
  29: ['natural-body','natural-body','Natural Body','#8ddcff'],
  16: ['selene', 'selene', 'Selene Clean', '#38d4ff'],
  17: ['perihelio', 'perihelio', 'Perihelio Crunch', '#219cfa'],
  18: ['pulsar', 'pulsar', 'Pulsar Lead', '#ae79f4'],
  19: ['alba', 'alba', 'Alba', '#65deff'],
  20: ['prisma', 'prisma', 'Prisma', '#8deaff'],
  21: ['orbita', 'orbita', 'Órbita', '#a58fff'],
  22: ['marea', 'marea', 'Marea', '#59dff0'],
  23: ['vector', 'vector', 'Vector', '#299dff'],
  24: ['quasar', 'quasar', 'Quásar', '#ac83f4'],
  3: ['bassman', '5f6a', 'Bassman 5F6-A', '#dbaf70'],
  4: ['marshall', '1959', '1959 Super Lead', '#d6bc82'],
  5: ['vox', 'ac30', 'AC30 Top Boost', '#c9a479'],
  6: ['twin', 'ab763', 'Twin Reverb AB763', '#b9c9d1'],
  7: ['orange', 'or120', 'OR120', '#f39b58'],
  8: ['aer', 'compact60', 'Compact 60 IV', '#aebdbb'],
  9: ['fishman', 'mini-bt', 'Loudbox Mini BT', '#dbb28e'],
  10: ['roland', 'ac60', 'AC-60', '#b6af91'],
  11: ['b15', 'b15n', 'B-15N', '#99b8bf'],
  12: ['svt', 'svtcl', 'SVT-CL', '#afb9bc'],
  13: ['aguilar', 'db751', 'DB 751', '#c4cbd1']
};
models[14] = models[8];
models[15] = models[12];
models[25] = ['aguilar-r3', 'db751', 'DB 751 · R3', '#c4cbd1'];

const mounted = new Map();
export function ampFace(type, compact = false) {
  const model = models[type];
  if (!model) return null;
  const [id, asset, name, accent] = model;
  const key = type + (compact ? '-tile' : '-panel');
  if (mounted.has(key)) return mounted.get(key);
  const group = document.createElement(compact ? 'span' : 'div');
  group.className = compact ? 'amp-face-compact' : 'amp-identity';
  group.dataset.ampModel = id;
  group.dataset.ampId = String(type);
  group.style.setProperty('--amp-accent', accent);
  const assetUrl = new URL(type===0?'./assets/amp-editor/clean-front.webp':'./assets/benzai-amps/' + asset + '.webp', import.meta.url);
  assetUrl.search = new URL(import.meta.url).search;
  const url = assetUrl.href;
  const image = document.createElement('img');
  image.className = 'amp-portrait';
  image.alt = '';
  image.draggable = false;
  image.src = url;
  if (compact) {
    group.append(image);
  } else {
    const title = 'Benzai ' + name;
    const enlarge = document.createElement('button');
    enlarge.type = 'button';
    enlarge.className = 'benzai-portrait-open';
    enlarge.setAttribute('aria-label', 'Editar ' + title);
    enlarge.title = 'Editar ' + title;
    enlarge.addEventListener('click', () => window.dispatchEvent(new CustomEvent('benzai-open-amplifier',{detail:{id:Number(type)}})));
    enlarge.append(image);
    const label = document.createElement('div');
    label.className = 'amp-nameplate';
    const brand = document.createElement('span');
    brand.textContent = 'Benzai';
    const identity = document.createElement('strong');
    identity.textContent = name;
    label.append(brand, identity);
    group.append(enlarge, label);
  }
  mounted.set(key, group);
  return group;
}
