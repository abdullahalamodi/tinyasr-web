// All inference takes place in this dedicated worker, on the user's device.
importScripts('./runtime/ort/ort.wasm.min.js');
ort.env.wasm.wasmPaths = new URL('./runtime/ort/', self.location.href).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
ort.env.wasm.proxy = false;
const tensor = (values,shape) => new ort.Tensor('int64', BigInt64Array.from(values,x=>BigInt(x)),shape);
const mask = (data,shape) => new ort.Tensor('bool', data,shape);
const one = v => new ort.Tensor('float32',Float32Array.of(v),[1]);
const status = (text,progress=null)=>postMessage({type:'status',text,progress});
let python, encoder, decoder, speech, loadedModel, loadedDiacritizer;
let presets;
const models = new Set(['full','micro','nano','pico','femto','atto']);
const letters = ['<PAD>','<BOS>','<EOS>',' ','$','&',"'",'*','<','>','A','D','E','H','S','T','Y','Z','b','d','f','g','h','j','k','l','m','n','p','q','r','s','t','v','w','x','y','z','|','}','<MASK>'];
const ar = ["ء","آ","أ","ؤ","إ","ئ","ا","ب","ة","ت","ث","ج","ح","خ","د","ذ","ر","ز","س","ش","ص","ض","ط","ظ","ع","غ","ف","ق","ك","ل","م","ن","ه","و","ى","ي"];
const bw = ["'","|",">","&","<","}","A","b","p","t","v","j","H","x","d","*","r","z","s","$","S","D","T","Z","E","g","f","q","k","l","m","n","h","w","Y","y"];
const a2b = Object.fromEntries(ar.map((x,i)=>[x,bw[i]])); a2b[' ']=' ';
const b2a = Object.fromEntries(Object.entries(a2b).map(([a,b])=>[b,a]));
const marks = ['','','','','ُّ','ٌّ','َّ','ًّ','ِّ','ٍّ','ً','ٍ','ٌ','َ','ِ','ْ','ُ','ّ'];
const cache = new Map();
async function makeSession(path) {
  const res=await fetch(new URL(path,self.location.href));
  if(!res.ok) throw Error('تعذر تحميل '+path);
  return ort.InferenceSession.create(await res.arrayBuffer(),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}
async function initPython(){
 if(python)return;
 status('جارٍ تجهيز قواعد النطق العربي…');
 importScripts('./runtime/python/pyodide.js');
 python=await loadPyodide({indexURL:new URL('./runtime/python/',self.location.href).href});
 python.FS.mkdirTree('/home/pyodide/frontend');
 for(const f of ['__init__.py','arabic_frontend.py','text.py','numbers.py','arabic_marks.py','arabic_rules.py','pronunciation.py']){
   const r=await fetch('./frontend/'+f);if(!r.ok)throw Error(f);
   python.FS.writeFile('/home/pyodide/frontend/'+f,await r.text());
 }
 python.runPython(`
import sys,json
sys.path.insert(0,'/home/pyodide')
from frontend import arabic_frontend as af
from frontend import text as tx
from frontend.numbers import expand_numbers
def get_parts(s):
    return json.dumps([p for p,_ in af.split_phrases(s)], ensure_ascii=False)
def get_packet(s, ds):
    parts=[p for p,_ in af.split_phrases(s)]
    tx._cache=dict(zip(parts,json.loads(ds)))
    p=tx.phonemize(s)
    return json.dumps({'ids':list(p.ids),'stress':list(p.stress),'marked':' '.join(p.diacritized)},ensure_ascii=False)
`);
}
function py(name,...args){const f=python.globals.get(name);try {return f(...args)}finally{f.destroy()}}
function srcFor(text){
 let clean=text.normalize('NFKC').replace(/ٱ/g,'ا').replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[^ء-غف-ي ]/g,' ').replace(/\s+/g,' ').trim();
 let b=[...clean].map(x=>a2b[x]).filter(x=>x!==undefined);
 return {b, ids:[1,...b.map(x=>letters.indexOf(x)),2]};
}
async function tashkeel(text,diacritizer){
 const key=diacritizer+":"+text;
 if(cache.has(key))return cache.get(key);
 const {b,ids}=srcFor(text);
 if(!b.length)return text;
 if(!encoder||!decoder||loadedDiacritizer!==diacritizer){
   if(encoder)await encoder.release();
   if(decoder)await decoder.release();
   encoder=decoder=null;
   const compact=diacritizer==='compact';
   status(compact?'جارٍ تحميل التشكيل الخفيف (27 ميجابايت)…':'جارٍ تحميل التشكيل الكامل (93 ميجابايت)…');
   const paths=compact?['./models/compact/encoder.onnx','./models/compact/decoder.onnx']:['./models/catt-encoder.onnx','./models/catt-decoder.onnx'];
   [encoder,decoder]=await Promise.all(paths.map(makeSession));
   loadedDiacritizer=diacritizer;
 }
 const n=ids.length;
 const enc=(await encoder.run({src:tensor(ids,[1,n]),src_mask:mask(new Uint8Array(n*n).fill(1),[1,1,n,n])}))[encoder.outputNames[0]];
 const target=[1];
 for(let i=0;i<n-1;i++){
   const l=target.length, trgm=new Uint8Array(l*l), cross=new Uint8Array(l*n);
   for(let q=0;q<l;q++) { if(target[q]!==0){for(let k=0;k<=q;k++)trgm[q*l+k]=target[k]!==0?1:0;cross.fill(1,q*n,(q+1)*n);}}
   const pred=(await decoder.run({trg:tensor(target,[1,l]),enc_src:enc,trg_mask:mask(trgm,[1,1,l,l]),src_trg_mask:mask(cross,[1,1,l,n])}))[decoder.outputNames[0]];
   const count=pred.dims[pred.dims.length-1], off=(l-1)*count;
   let best=0;for(let j=1;j<count;j++)if(pred.data[off+j]>pred.data[off+best])best=j;
   target.push(ids[i+1]===3?3:best);
   if(i%10===0)status('جارٍ تشكيل النص المحلي…',i/(n-1));
 }
 const result=b.map((letter,i)=>(b2a[letter]??letter)+(letter===' '?'':marks[target[i+1]]||'')).join('');
 cache.set(key,result);
 return result;
}
async function run(data){
 const started=performance.now();
 const model=models.has(data.model)?data.model:'full';
 const voice=Math.min(7,Math.max(0,Number(data.voice)||0));
 const speed=Math.min(1.6,Math.max(.6,Number(data.speed)||1)),pitch=Math.min(4,Math.max(-4,Number(data.pitch)||0)),range=Math.min(2,Math.max(0,Number(data.intonation)));
 const diacritizer=data.diacritizer==='full'?'full':'compact';
 if(model!==loadedModel){
   status('جارٍ تحميل النموذج الصوتي…');
   if(speech)await speech.release();
   speech=await makeSession('./models/'+(model==='full'?'':model+'/')+'model.onnx');
   loadedModel=model;
 }
 const input=data.text.trim().slice(0,3000);
 if(!presets){const res=await fetch('./presets.json');if(!res.ok)throw Error('تعذر تحميل الأمثلة.');presets=new Map((await res.json()).map(x=>[x.text,x.packets]));}
 let audioParts=[], diacritized=[];
 async function renderPacket(packet) {
   status('جارٍ توليد الصوت…');
   const n=packet.ids.length;
   const result=await speech.run({tokens:tensor(packet.ids,[1,n]),stress:tensor(packet.stress,[1,n]),voice:tensor([voice],[1]),speed:one(speed),pitch_shift:one(pitch*.058),pitch_range:one(range)});
   const audio=result.audio.data;
   if(!audio.length||!audio.every(Number.isFinite))throw Error('لم ينتج النموذج صوتًا صالحًا.');
   audioParts.push(new Float32Array(audio));diacritized.push(packet.marked);
 }
 // Limit each call to bounded phrases for the model's maximum 512-token graph.
 async function read(piece){
   const phrases=JSON.parse(py('get_parts',piece));
   if(!phrases.length)return;
   if(phrases.some(p=>p.length>115)){
      const words=piece.split(/\s+/), m=Math.floor(words.length/2);
      if(m>0){await read(words.slice(0,m).join(' '));await read(words.slice(m).join(' '));return;}
   }
   let ds=[];
   for(const p of phrases)ds.push(await tashkeel(p,diacritizer));
   const packet=JSON.parse(py('get_packet',piece,JSON.stringify(ds)));
   if(packet.ids.length>500){
     const words=piece.split(/\s+/),m=Math.floor(words.length/2);if(!m)throw Error('كلمة طويلة جدًا.');await read(words.slice(0,m).join(' '));await read(words.slice(m).join(' '));return;
   }
   await renderPacket(packet);
 }
 // The public example sentences have exact precomputed CATT phoneme inputs,
 // not prerecorded audio. Every voice, speed and pitch is synthesized live.
 if(presets.has(input)){
   for(const packet of presets.get(input))await renderPacket(packet);
 }else{
   await initPython();
   const text=py('expand_numbers',input);
   const chunks=text.match(/[^.!?؟…]+[.!?؟…]*/g)||[];
   for(const c of chunks)if(c.trim())await read(c.trim());
 }
 if(!audioParts.length)throw Error('اكتب نصًا عربيًا للقراءة.');
 const gap=2880, length=audioParts.reduce((sum,p)=>sum+p.length,0)+gap*(audioParts.length-1), out=new Float32Array(length);
 let offset=0,peak=0;
 for(const p of audioParts){out.set(p,offset);offset+=p.length+gap;for(const s of p)peak=Math.max(peak,Math.abs(s));}
 if(!peak)throw Error('الصوت فارغ.');
 for(let i=0;i<out.length;i++)out[i]*=.9/peak;
 postMessage({type:'result',pcm:out.buffer,rate:24000,marked:diacritized.join('\n'),elapsed:(performance.now()-started)/1000},[out.buffer]);
}
let busy=false;
self.onmessage=async ({data})=>{
 if(busy||data.type!=='speak')return;
 busy=true;
 try{await run(data)}catch(e){postMessage({type:'error',text:String(e?.message||e)});}finally{busy=false}
};
