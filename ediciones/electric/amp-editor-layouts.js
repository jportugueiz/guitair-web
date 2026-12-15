const tone=['gain','bass','mid','treble','presence','master'];
const rows=(xs,y,r,keys=tone)=>xs.map((x,i)=>[x,y,r,keys[i]]);
// Coordinates are in a 360 × 180 reference frame, projected onto each original photograph.
// Cada perilla controla lo que dice su rótulo pintado (BLEND del Vector no tiene parámetro: queda como imagen).
export const layouts={
 'dynamic-drive':{k:rows([102,139,174,210,248,287],135,9),meters:[[147,70,44,15,'in'],[213,70,44,15,'out']],lights:[[86,70,7,21,'heat'],[106,71,6,17,'heat'],[254,71,6,17,'heat'],[273,70,7,21,'heat'],[70,134,5,5],[320,128,7,2]]},
 'natural-body':{k:rows([81,122,162,203,244,285],49,10,['master','bass','mid','treble','presence','reverb']),lights:[[320,53,6,6],[179,111,35,34,'ring'],[53,53,3,3]]},
 'solid-core':{k:[...rows([50,71,89,109,129,230,252],107,8,['gain','bass','lowmid','highmid','treble','character','presence']),[292,106,20,'master']],meters:[[180,105,60,27,'out']],lights:[[323,99,3,3],[323,108,3,3],[323,115,3,3]]},
};
export const assets=['clean','','','5f6a','1959','ac30','ab763','or120','compact60','mini-bt','ac60','b15n','svtcl','db751','compact60','svtcl','selene','perihelio','pulsar','alba','prisma','orbita','marea','vector','quasar','db751','dynamic-drive','dynamic-drive','solid-core','natural-body'];
for(const [id,xs,y,r,lamp] of [
 ['5f6a',[52,103,154,205,256,309],96,18,[331,26,14,7]],
 ['ac30',[46,101,154,206,261,313],94,17,[324,32,9,7]],
 ['compact60',[50,102,154,206,261,313],90,21,[304,32,5,8]],
 ['ac60',[66,112,158,203,249,294],92,15,[329,32,8,6]]
])layouts[id]={deck:true,cabinet:'./assets/benzai-amps/'+id+'.webp',file:'./assets/amp-editor/'+id+'-deck.webp',k:rows(xs,y,r,['gain','bass','mid','treble','character','master']),lights:[lamp]};
layouts.prisma={file:'./assets/amp-editor/prisma-front.webp',k:[[278,57,8,'gain'],[290,79,7,'character'],[300,99,7,'presence'],[313,119,7,'reverb']],lights:[[305,54,4,3]]};
const fronts={
 clean:{k:rows([129,190,251],49,15,['gain','character','master']),lights:[[320,51,4,4]]},
 '1959':{k:rows([120,152,183,215,246,276],121,8),lights:[[87,121,6,6]]},
 ab763:{k:rows([69,87,108,126,168,189,207,252,273],37,5,['gain','bass','mid','treble','presence','reverb','master','lowmid','highmid']),lights:[[296,37,6,4]],toggles:[[149.7,39.2,4,6.2,'twin_bright_normal',true],[232.7,38.2,4,6.2,'twin_bright_vibrato',true]]},
 alba:{k:rows([84,112,135,226,255,286],54,8,['gain','bass','mid','treble','reverb','master']),meters:[[180,53,46,20,'out']],lights:[]},
 b15n:{k:rows([109,133,159,184,208],41,6,['gain','bass','b15treble','presence','master']),lights:[[171,19,6,11,'heat'],[198,19,6,11,'heat'],[243,42,5,4]]},
 db751:{k:rows([109,151,188,223,258],94,10,['gain','treble','lowmid','bass','master']),meters:[],bars:[[292,93,6,22]],lights:[[76,88,3,3],[76,97,3,3]]},
 marea:{k:rows([232,253,270,287,305,321],93,5,['gain','bass','lowmid','highmid','treble','master']),meters:[[282,50,56,16,'out']],lights:[[321,115,4,3]]},
 'mini-bt':{k:rows([123,155,189,223,255],59,8,['gain','bass','mid','treble','master']),lights:[[305,56,5,4],[79,60,3,3]]},
 or120:{k:rows([59,108,156,206,254,302],122,12,['gain','bass','treble','presence','fac','master']),lights:[[61,91,6,8,'heat'],[86,88,7,11,'heat'],[119,86,9,13,'heat'],[163,86,10,13,'heat'],[207,85,6,9,'heat'],[251,89,4,4]],bars:[[295,86,46,4]]},
 orbita:{k:rows([91,122,154,185,216,246,278],143,7,['gain','bass','mid','treble','presence','reverb','master']),meters:[[142,32,27,15,'in'],[217,32,27,15,'out']],lights:[[180,32,8,4],[310,140,3,3]]},
 perihelio:{k:rows([104,147,186,226,264,301],131,10),lights:[[90,78,7,13,'heat'],[123,74,8,14,'heat'],[159,72,9,15,'heat'],[203,72,9,15,'heat'],[238,75,8,13,'heat'],[270,78,8,13,'heat'],[69,132,6,4]]},
 pulsar:{k:rows([80,107,135,162,190,215,239,265],132,8,['gain','bass','lowmid','mid','highmid','treble','presence','master']),lights:[[126,77,9,17,'heat'],[163,77,9,17,'heat'],[202,77,9,17,'heat'],[238,78,9,15,'heat'],[53.7,124.5,4.8,3.6],[322.7,132,8,6,'cab']],toggles:[[54,134,6,4.6,'amp_enabled',false],[301,133.5,6,4.6,'cab_enabled',false]]},
 quasar:{k:rows([89,126,162,198,236,272],131,9,['gain','bass','lowmid','highmid','treble','master']),lights:[[63,77,6,12,'heat'],[88,68,10,18,'heat'],[112,77,6,12,'heat'],[248,77,6,12,'heat'],[273,68,10,18,'heat'],[298,77,6,12,'heat'],[180,67,8,7]]},
 selene:{k:rows([81,107,132,156,227,251],51,5,['master','treble','mid','bass','presence','reverb']),meters:[[179,37,39,21,'out']],lights:[[280,52,5,4]]},
 svtcl:{k:rows([136,180,223,268,312],74,13,['gain','bass','mid','treble','master']),lights:[[104,65,3,3],[104,74,3,3],[104,82,3,3],...[71,137,201,248,292].map(x=>[x,116,5,11,'heat'])]},
 vector:{k:rows([77,119,149,178,210,249,290],107,10,['gain','bass','lowmid','highmid','treble','blend','master']),bars:[[101,74,122,5]],lights:[[320,96,5,4]]}
};
for(const [id,front] of Object.entries(fronts))layouts[id]={...front,file:'./assets/amp-editor/'+id+'-front.webp'};
