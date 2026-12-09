export const SECTION_SET='GuitAIr · Demo de secciones';
export const SECTION_RECIPES=[
  {section:'Intro',description:'Arpegio abierto · Room y chorus leve',changes:{output_gain_db:-9,low_db:.5,high_db:-.5,comp_enabled:true,comp_ratio:2,reverb_enabled:true,reverb_type:1,reverb_mix:.18,mod_enabled:true,mod_mix:.07,mod_rate_hz:.5,mod_depth_ms:2}},
  {section:'Estrofa',description:'Cercana y cálida · dinámica suave',changes:{output_gain_db:-10,low_db:1,high_db:-1,comp_enabled:true,comp_ratio:2.2,comp_threshold_db:-24,reverb_enabled:true,reverb_type:1,reverb_mix:.09}},
  {section:'Coro',description:'Más presencia · Plate y eco discreto',changes:{output_gain_db:-8,mid_db:.5,high_db:.5,comp_enabled:true,comp_ratio:2.8,comp_threshold_db:-25,comp_makeup_db:1,delay_enabled:true,delay_mix:.13,delay_feedback:.22,reverb_enabled:true,reverb_type:3,reverb_mix:.16}},
  {section:'Puente',description:'Ambiente amplio · Tape y Hall filtrados',changes:{output_gain_db:-10,low_db:-.5,high_db:-1,mod_enabled:true,mod_type:0,mod_mix:.12,mod_rate_hz:.4,mod_depth_ms:3,delay_enabled:true,delay_color:1,delay_mix:.22,delay_feedback:.32,reverb_enabled:true,reverb_type:2,reverb_mix:.23,reverb_decay:.72}},
  {section:'Solo',description:'Foco en medios · delay con puntillo',changes:{output_gain_db:-7,mid_db:1.5,high_db:.5,comp_enabled:true,comp_ratio:3,comp_threshold_db:-25,comp_makeup_db:1,delay_enabled:true,delay_color:1,delay_mix:.22,delay_feedback:.28,reverb_enabled:true,reverb_type:3,reverb_mix:.12}}
];
export function sectionPresets(catalog){
  return SECTION_RECIPES.map(r=>({id:'guitair-section-'+r.section.toLowerCase(),name:r.section,origin:'factory',
    hierarchy:{artist:'GuitAIr',guitar:'Acústica',show:'Demostración',song:SECTION_SET,section:r.section},
    versions:[{version:1,params:{...structuredClone(catalog.defaults),bpm:96,bypass:false,loop_quantize:false,loop_level:.35,loop_feedback:.65,reverb_hp_hz:150,reverb_lp_hz:6500,...r.changes},verified:false,created_at:'2026-11-16T00:00:00.000Z'}]}));
}
