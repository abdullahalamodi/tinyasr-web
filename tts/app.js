const by=id=>document.getElementById(id);
const defaultText='تقع مدينة القاهرة على ضفاف نهر النيل، وهي من أكبر المدن في العالم العربي.';
const examples=[
 'مرحبًا بكم، هذا نموذج صغير لتحويل النص إلى كلام باللغة العربية الفصحى.',
 defaultText,
 'هل يمكنك أن تخبرني عن حالة الطقس غدًا؟ أريد أن أخرج في نزهة مع أصدقائي.',
 'يبلغ عدد سكان المدينة مليوني شخص ويشكّل الشباب أكثر من ثلث السكان.',
 'العلم نور، والجهل ظلام. ومن جدّ وجد، ومن زرع حصد.'
];
const inputs=['model','voice','speed','pitch','intonation','diacritizer'];
const defaults={model:'full',voice:'1',speed:'1',pitch:'0',intonation:'1',diacritizer:'compact'};
function update(){by('count').textContent=by('text').value.length+' / 3000';by('speed-value').textContent=Number(by('speed').value).toFixed(2)+'×';by('pitch-value').textContent=by('pitch').value;by('intonation-value').textContent=Number(by('intonation').value).toFixed(1);}
for(const id of inputs)by(id).addEventListener('input',()=>{update();refreshAssets()});
by('text').addEventListener('input',()=>{update();refreshAssets()});
examples.forEach((sample,i)=>{const b=document.createElement('button');b.type='button';b.textContent='مثال '+(i+1);b.title=sample;b.onclick=()=>{by('text').value=sample;update();refreshAssets()};by('examples').append(b)});
by('reset').onclick=()=>{for(const [id,v] of Object.entries(defaults))by(id).value=v;update();refreshAssets()};
by('clear').onclick=()=>{by('text').value='';update();refreshAssets();by('text').focus()};
let settings={};try{settings=JSON.parse(localStorage.getItem('tinyasr.settings.v1')||'{}')}catch{}
by('theme').value=settings.theme||'auto';
function theme(){if(by('theme').value==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=by('theme').value;}
by('theme').onchange=()=>{theme();try{localStorage.setItem('tinyasr.settings.v1',JSON.stringify({...settings,theme:by('theme').value}))}catch{}};
theme();update();
const cacheReady=('serviceWorker' in navigator&&isSecureContext)
 ? navigator.serviceWorker.register('../sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null)
 : Promise.resolve(null);
const manifestPromise=fetch('./manifest.json').then(r=>{if(!r.ok)throw Error('تعذر قراءة أحجام الملفات.');return r.json()});
const ASSETS='tinyasr-shell-v4';
let locked=false,assetRevision=0,assetSummary=null;
const mb=b=>(b/1e6).toFixed(1)+' MB';
const urlFor=p=>new URL(p,location.href).href;
async function assetPlan(){
 const m=await manifestPromise;
 const model=by('model').value;
 const custom=by('text').value.trim()!==''&&!examples.includes(by('text').value.trim());
 const files=[...m.ort,...m[model],...(custom?[...m.python,...m[by('diacritizer').value==='full'?'full-diacritizer':'compact']]:[])];
 const cache=await caches.open(ASSETS), missing=[];
 for(const f of files){const hit=await cache.match(urlFor(f.path));if(!hit)missing.push(f);}
 return {cache,files,missing,custom,total:files.reduce((n,f)=>n+f.bytes,0),bytes:missing.reduce((n,f)=>n+f.bytes,0)};
}
async function refreshAssets(){
 const revision=++assetRevision;
 by('prepare').disabled=true;by('speak').disabled=true;
 if(locked)return;
 try {
  const info=await assetPlan();if(revision!==assetRevision||locked)return;
  assetSummary=info;
  by('load-info').textContent='حجم الملفات المطلوبة: '+mb(info.total)+' · المتبقي: '+mb(info.bytes);
  by('prepare').textContent=info.bytes?'تحميل الملفات ('+mb(info.bytes)+')':'الملفات جاهزة ✓';
  by('prepare').disabled=!info.bytes;
  by('speak').disabled=!!info.bytes||!/[ء-ي]/.test(by('text').value);
  by('prepare').classList.toggle('primary',!!info.bytes);
  by('download-state').textContent=info.bytes?'لن يبدأ التنزيل قبل الضغط على الزر.':'جميع الملفات المطلوبة محفوظة على هذا الجهاز.';
 }catch(e){if(revision===assetRevision){by('load-info').textContent='التخزين المحلي غير متاح: '+e.message;by('download-state').textContent='استخدم متصفحًا يدعم التخزين المحلي الآمن.';}}
}
async function explicitDownload(){
 if(locked)return;
 locked=true;setControls(true);
 const plan=await assetPlan();if(!plan.bytes){locked=false;setControls(false);await refreshAssets();return;}by('download-progress').hidden=false;by('download-progress').max=plan.bytes;by('download-progress').value=0;
 let done=0;
 try{
   await Promise.race([cacheReady,new Promise(resolve=>setTimeout(resolve,4000))]);
   for(const file of plan.missing){
    const url=urlFor(file.path);
    if(await plan.cache.match(url)){done+=file.bytes;continue;}
    const r=await fetch(url,{headers:{'X-TinyASR-Download':'1'}});
    if(!r.ok)throw Error('تعذر تنزيل ملف من ملفات التشغيل: '+r.status);
    // Stream bytes, show real file progress, and persist a complete response only.
    const reader=r.body.getReader();let received=0;const chunks=[];
    while(true){const {done:end,value}=await reader.read();if(end)break;chunks.push(value);received+=value.byteLength;by('download-progress').value=done+received;by('download-state').textContent='تم تحميل '+mb(done+received)+' من '+mb(plan.bytes);}
    if(received!==file.bytes)throw Error('حجم الملف غير مطابق؛ أعد المحاولة.');
    const headers=new Headers(r.headers);headers.delete('content-encoding');headers.delete('content-length');headers.delete('vary');
    await plan.cache.put(url,new Response(new Blob(chunks),{status:200,headers}));
    done+=received;by('download-progress').value=done;
   }
   by('status').className='';by('status').textContent='الملفات جاهزة. اضغط توليد الصوت.';
 }catch(e){by('status').className='error';by('status').textContent='تعذر التحميل: '+e.message;}
 finally{locked=false;setControls(false);by('download-progress').hidden=true;await refreshAssets();}
}
by('prepare').onclick=()=>explicitDownload().catch(e=>{by('status').className='error';by('status').textContent=e.message;locked=false;setControls(false);refreshAssets()});

let worker, audioURL;
function wav(pcm,rate){const b=new ArrayBuffer(44+pcm.length*2),v=new DataView(b);const str=(s,o)=>[...s].forEach((x,i)=>v.setUint8(o+i,x.charCodeAt(0)));str('RIFF',0);v.setUint32(4,b.byteLength-8,true);str('WAVEfmt ',8);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str('data',36);v.setUint32(40,pcm.length*2,true);for(let i=0;i<pcm.length;i++)v.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,pcm[i]))*32767),true);return new Blob([b],{type:'audio/wav'})}
function setControls(flag){for(const id of ['speak','prepare','text','clear','reset',...inputs])by(id).disabled=flag;for(const b of by('examples').children)b.disabled=flag;}
function busy(flag){locked=flag;setControls(flag);by('progress').hidden=!flag;by('speak').textContent=flag?'جارٍ التوليد…':'توليد الصوت';if(!flag)refreshAssets()}
function fail(text){busy(false);by('status').className='error';by('status').textContent='تعذر توليد الصوت: '+text;worker?.terminate();worker=null;}
function receive({data:m}){
 if(m.type==='status'){by('status').textContent=m.text;by('status').className='';if(m.progress===null)by('progress').removeAttribute('value');else by('progress').value=m.progress;}
 else if(m.type==='error')fail(m.text);
 else if(m.type==='result'){
  const pcm=new Float32Array(m.pcm);if(audioURL)URL.revokeObjectURL(audioURL);
  audioURL=URL.createObjectURL(wav(pcm,m.rate));by('player').src=audioURL;by('download').href=audioURL;by('marked').textContent=m.marked;by('metrics').textContent=(pcm.length/m.rate).toFixed(1)+' ثانية من الصوت · '+m.elapsed.toFixed(1)+' ثانية للتوليد';by('result').hidden=false;by('status').textContent='تم توليد الصوت محليًا. يمكنك الاستماع إليه أو تنزيله.';busy(false);by('player').play().catch(()=>{});
 }
}
by('speak').onclick=async()=>{if(locked)return;const text=by('text').value.trim();if(!/[ء-ي]/.test(text)){by('status').textContent='اكتب نصًا عربيًا أولًا.';return;}busy(true);try{const plan=await assetPlan();if(plan.bytes){busy(false);return;}}catch(e){fail(e.message);return;}by('status').className='';by('status').textContent='جارٍ تجهيز النموذج…';try{await Promise.race([cacheReady,new Promise(resolve=>setTimeout(resolve,4000))]);if(!worker){worker=new Worker('./worker.js?v=3');worker.onmessage=receive;worker.onerror=e=>fail(e.message)}worker.postMessage({type:'speak',text,...Object.fromEntries(inputs.map(id=>[id,by(id).value]))});}catch(e){fail(e.message)}};

refreshAssets();
