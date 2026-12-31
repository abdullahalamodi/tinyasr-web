// Dedicated browser-local speech synthesis using Wasl's compressed model.
const ASSETS='tinyasr-shell-v4';
const pathUrl=path=>new URL(path,self.location.href).href;
async function unpack(path){
  const cache=await caches.open(ASSETS), r=await cache.match(pathUrl(path));
  if(!r)throw Error('ملفات التشغيل غير مكتملة. أعد تحميلها من الصفحة.');
  if(!path.endsWith('.gz'))return r.arrayBuffer();
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
importScripts('./runtime/ort.wasm.min.js','./vendor/phonemizer.js');
ort.env.wasm.wasmPaths=new URL('./runtime/',self.location.href).href;
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
let voiceSession;
async function init(){
  if(voiceSession)return voiceSession;
  ort.env.wasm.wasmBinary=new Uint8Array(await unpack('runtime/ort-wasm-simd-threaded.wasm.gz'));
  voiceSession=await ort.InferenceSession.create(await unpack('models/voice.onnx.gz'),{
    executionProviders:['wasm']
  });
  return voiceSession;
}
const status=(text,progress=null)=>postMessage({type:'status',text,progress});
const bounded=(value,fallback,min,max)=>Number.isFinite(Number(value))?Math.min(max,Math.max(min,Number(value))):fallback;
let busy=false;
self.onmessage=async({data})=>{
  if(busy||data.type!=='speak')return;
  busy=true;
  try{
    const started=performance.now(), caseEnding=!!data.caseEnding;
    const speaker=String(data.voice)==='1'?1:0;
    const normalized=normalizeText(String(data.text||'').trim().slice(0,7500));
    const sentences=segments(normalized,125);
    if(!sentences.length)throw Error('اكتب نصًا عربيًا أو إنجليزيًا للقراءة.');
    status('جارٍ تجهيز النموذج الصوتي…');
    const session=await init();
    if(/[A-Za-z]/.test(normalized))await loadEnglish();
    const blocks=[];
    let total=0;
    for(let i=0;i<sentences.length;i++){
      const text=sentences[i];
      status('جارٍ توليد المقطع '+(i+1)+' من '+sentences.length,i/sentences.length);
      const {ids,stress}=phonemes(text,caseEnding);
      if(ids.length>480&&text.includes(' ')){
        const at=Math.max(text.lastIndexOf(' ',Math.ceil(text.length/2)),text.indexOf(' '));
        sentences.splice(i,1,text.slice(0,at),text.slice(at+1));i--;continue;
      }
      if(ids.length>510)throw Error('قسّم النص إلى جمل أقصر.');
      if(ids.length<3)continue;
      const result=await session.run({tokens:int(ids),stress:int(stress),voice:int([speaker],[1]),
        speed:scalar(bounded(data.speed,1,.6,1.6)),pitch_shift:scalar(bounded(data.pitch,0,-4,4)*Math.log(2)/12),
        pitch_range:scalar(bounded(data.intonation,1,0,2))});
      const audio=result.audio.data;
      if(!audio.length||!audio.every(Number.isFinite)||!audio.some(x=>Math.abs(x)>.001))throw Error('تعذّر توليد صوت صالح.');
      blocks.push(new Float32Array(audio));total+=audio.length;
      if(total>24_000*900)throw Error('النص طويل جدًا؛ قسّمه إلى مقاطع.');
    }
    if(!total)throw Error('لم ينتج النموذج صوتًا.');
    const gap=4800, pcm=new Float32Array(total+(blocks.length-1)*gap);
    let position=0,peak=0;
    for(const block of blocks){pcm.set(block,position);position+=block.length+gap;for(const sample of block)peak=Math.max(peak,Math.abs(sample));}
    const gain=Math.min(.9/peak,4);
    for(let i=0;i<pcm.length;i++)pcm[i]*=gain;
    postMessage({type:'result',pcm:pcm.buffer,rate:24000,elapsed:(performance.now()-started)/1000},[pcm.buffer]);
  }catch(error){postMessage({type:'error',text:String(error?.message||error)});}
  finally{busy=false;}
};

