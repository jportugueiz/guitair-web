// Ganancia fija posterior al motor 208v. DI de 60 s a 48 kHz, controles centrales,
// entrada original y micrófono directo. Objetivo común de -32.7 LUFS integrados.
// Una entrada por pedalera porque Clean no utiliza el mismo material en las tres.
const trimDb={
 acoustic:{0:-4.322, 8:-7.432, 9:-6.43, 10:-7.458, 14:-7.445, 19:-4.614, 20:-6.001, 21:-5.96, 29:-1.272},
 bass:{0:-8.353, 11:-9.25, 12:-9.281, 13:-11.712, 15:-7.723, 22:-10.007, 23:-11.911, 24:-18.153, 25:-11.987, 28:-0.066},
 electric:{0:-5.53, 1:-17.685, 2:-17.461, 3:-13.36, 4:-6.556, 5:-0.923, 6:-0.886, 7:-9.583, 16:-4.276, 17:-11.455, 18:-13.896, 26:-4.832, 27:-11.749},
};
export function ampLevel(params,edition){
 if(!params?.amp_enabled||params.bypass)return 1;
 return 10**((trimDb[edition]?.[params.amp_type]??0)/20);
}
