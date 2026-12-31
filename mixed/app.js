const by=id=>document.getElementById(id);
const examples=[
 'أرسلت لك رابط الـ meeting على WhatsApp، لا تنس مراجعة الـ slides قبل الاجتماع.',
 'نستخدم Python وJavaScript لتطوير تطبيقات تعمل على الويب.',
 'يعمل هذا النموذج محليًا داخل المتصفح، دون رفع البيانات إلى خادم.'
];
const inputs=['voice','speed','pitch','intonation','case-ending'];
const defaults={voice:'0',speed:'1',pitch:'0',intonation:'1','case-ending':false};
let locked=false, planReady=false, available=false, shape=null, worker=null, audioURL=null;
const ASSETS='tinyasr-shell-v4',urlFor=p=>new URL(p,location.href).href;
const mb=b=>(b/1e6).toFixed(1)+' MB';
const hasText=()=>/[ء-يA-Za-z]/.test(by('text').value);
function update(){
  by('count').textContent=by('text').value.length+' / 3000';
  by('speed-value').textContent=Number(by('speed').value).toFixed(2)+'×';
  by('pitch-value').textContent=by('pitch').value;
  by('intonation-value').textContent=Number(by('intonation').value).toFixed(1);
}
function clearResult(){
  if(audioURL){by('player').pause();URL.revokeObjectURL(audioURL);audioURL=null;}
  by('player').removeAttribute('src');by('player').load();
  by('download').removeAttribute('href');by('result').hidden=true;
}
function invalidateText(){
  by('marked').value='';by('marked-box').hidden=true;clearResult();
  update();updateControls();
}
const manifestPromise=fetch('./manifest.json').then(async r=>{
  if(!r.ok)throw Error('تعذّر قراءة حجم النموذج.');
  const manifest=await r.json();
  if(!Array.isArray(manifest.files)||!manifest.files.length)throw Error('بيانات الملفات غير صالحة.');
  return manifest.files;
});
const cacheReady=('serviceWorker' in navigator&&isSecureContext)
  ? navigator.serviceWorker.register('../sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null)
  : Promise.resolve(null);
function setStatus(text,error=false){by('status').textContent=text;by('status').className=error?'error':'';}
function updateControls(){
  for(const id of ['text','clear','reset',...inputs,'marked'])by(id).disabled=locked;
  by('prepare').disabled=locked||available||!planReady||!window.caches;
  by('form').disabled=locked||!available||!hasText();
  by('speak').disabled=locked||!available||!hasText();
  for(const b of by('examples').children)b.disabled=locked;
}
function refreshAssets(){
  return assetPlan().then(info=>{
    available=!info.bytes;planReady=true;
    by('load-info').textContent='حجم حزمة النموذج والتشغيل: '+mb(info.total)+' · المتبقي: '+mb(info.bytes);
    by('prepare').textContent=available?'الملفات جاهزة ✓':'تحميل الملفات ('+mb(info.bytes)+')';
    by('download-state').textContent=available?'ملفات التشغيل محفوظة محليًا.':'لن يبدأ التنزيل قبل الضغط على الزر.';
    updateControls();return info;
  }).catch(e=>{
    available=false;planReady=false;by('load-info').textContent='التخزين المحلي غير متاح: '+e.message;
    by('prepare').disabled=true;by('form').disabled=true;by('speak').disabled=true;
  });
}
async function assetPlan(){
  const files=await manifestPromise,cache=await caches.open(ASSETS),missing=[];
  for(const file of files){if(!await cache.match(urlFor(file.path)))missing.push(file);}
  return {cache,files,missing,total:files.reduce((n,f)=>n+f.bytes,0),bytes:missing.reduce((n,f)=>n+f.bytes,0)};
}
const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
async function sha(buffer){return hex(await crypto.subtle.digest('SHA-256',buffer))}
async function download(){
  if(locked)return;
  locked=true;updateControls();
  let done=0;
  try{
    const plan=await assetPlan();
    const p=by('download-progress');p.hidden=false;p.max=plan.bytes||1;p.value=0;
    await Promise.race([cacheReady,new Promise(r=>setTimeout(r,4000))]);
    for(const file of plan.missing){
      const url=urlFor(file.path);
      if(await plan.cache.match(url)){done+=file.bytes;continue;}
      const response=await fetch(url,{headers:{'X-TinyASR-Download':'1'}});
      if(!response.ok)throw Error('تعذّر تنزيل '+file.path+' ('+response.status+')');
      const reader=response.body.getReader(),chunks=[];let received=0;
      while(true){
        const {done:end,value}=await reader.read();if(end)break;
        chunks.push(value);received+=value.byteLength;
        p.value=done+received;
        by('download-state').textContent='تم تحميل '+mb(done+received)+' من '+mb(plan.bytes);
      }
      if(received!==file.bytes)throw Error('حجم الملف غير مطابق. أعد المحاولة.');
      const blob=new Blob(chunks),bytes=await blob.arrayBuffer();
      if(await sha(bytes)!==file.sha256)throw Error('فشل التحقق من سلامة الملف.');
      const headers=new Headers(response.headers);
      headers.delete('content-encoding');headers.delete('content-length');headers.delete('vary');
      await plan.cache.put(url,new Response(blob,{status:200,headers}));
      done+=received;p.value=done;
    }
    setStatus('الملفات جاهزة. يمكنك تشكيل النص أو توليد الصوت.');
  }catch(e){setStatus('تعذّر التحميل: '+e.message,true);}
  finally{locked=false;by('download-progress').hidden=true;await refreshAssets();}
}
async function loadKitab(){
  if(shape)return shape;
  const cache=await caches.open(ASSETS),r=await cache.match(urlFor('models/tashkeel-kitab.js.gz'));
  if(!r)throw Error('أكمل تحميل الملفات أولًا.');
  const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'})), script=document.createElement('script');
  try{
    await new Promise((resolve,reject)=>{
      script.onload=resolve;script.onerror=()=>reject(Error('تعذّر تشغيل التشكيل المحلي.'));
      script.src=url;document.head.append(script);
    });
    shape=await window.TashkeelKitab.load();
    return shape;
  }finally{script.remove();URL.revokeObjectURL(url);}
}
async function shapeText(){
  setStatus('جارٍ تشكيل النص محليًا…');
  const kitab=await loadKitab();
  by('marked').value=kitab.tashkeel(by('text').value,{caseEnding:by('case-ending').checked});
  by('marked-box').hidden=false;
  return by('marked').value;
}
function finish(message,error=false){
  locked=false;by('progress').hidden=true;updateControls();setStatus(message,error);
}
function wav(pcm,rate){
  const b=new ArrayBuffer(44+pcm.length*2),v=new DataView(b);
  const str=(s,o)=>[...s].forEach((x,i)=>v.setUint8(o+i,x.charCodeAt(0)));
  str('RIFF',0);v.setUint32(4,b.byteLength-8,true);str('WAVEfmt ',8);v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);str('data',36);v.setUint32(40,pcm.length*2,true);
  for(let i=0;i<pcm.length;i++)v.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,pcm[i]))*32767),true);
  return new Blob([b],{type:'audio/wav'});
}
function receive({data}){
  if(data.type==='status'){
    setStatus(data.text);const p=by('progress');if(data.progress==null)p.removeAttribute('value');else p.value=data.progress;
  }else if(data.type==='error'){
    worker?.terminate();worker=null;finish('تعذّر التوليد: '+data.text,true);
  }else if(data.type==='result'){
    const pcm=new Float32Array(data.pcm);
    if(audioURL)URL.revokeObjectURL(audioURL);
    audioURL=URL.createObjectURL(wav(pcm,data.rate));
    by('player').src=audioURL;by('download').href=audioURL;
    by('metrics').textContent=(pcm.length/data.rate).toFixed(1)+' ثانية صوت · '+data.elapsed.toFixed(1)+' ثانية للتوليد';
    by('result').hidden=false;finish('تم توليد الصوت على جهازك. يمكنك الاستماع إليه أو تنزيله.');
    by('player').play().catch(()=>{});
  }
}
async function run(speak){
  if(locked||!available||!hasText())return;
  locked=true;updateControls();by('progress').hidden=false;by('progress').removeAttribute('value');
  try{
    if((await assetPlan()).bytes)throw Error('أعد تحميل الملفات المفقودة أولًا.');
    const text=by('marked').value.trim()&&!by('marked-box').hidden?by('marked').value:await shapeText();
    if(!speak){finish('تم تشكيل النص. يمكنك تعديل الحركات قبل توليد الصوت.');return;}
    clearResult();
    if(!worker){worker=new Worker('./worker.js?v=1');worker.onmessage=receive;worker.onerror=e=>{
      worker?.terminate();worker=null;finish('تعذّر تشغيل النموذج: '+e.message,true);
    };}
    worker.postMessage({type:'speak',text,voice:by('voice').value,speed:by('speed').value,pitch:by('pitch').value,
      intonation:by('intonation').value,caseEnding:by('case-ending').checked});
  }catch(e){finish(e.message,true);refreshAssets();}
}
for(const id of ['voice','speed','pitch','intonation'])by(id).addEventListener('input',()=>{update();clearResult();});
by('text').addEventListener('input',invalidateText);
by('case-ending').addEventListener('change',invalidateText);
by('marked').addEventListener('input',clearResult);
examples.forEach((sample,i)=>{
  const b=document.createElement('button');b.type='button';b.textContent='مثال '+(i+1);b.title=sample;
  b.onclick=()=>{by('text').value=sample;invalidateText();};by('examples').append(b);
});
by('clear').onclick=()=>{by('text').value='';invalidateText();by('text').focus();};
by('reset').onclick=()=>{for(const [id,val] of Object.entries(defaults)){if(typeof val==='boolean')by(id).checked=val;else by(id).value=val;}invalidateText();};
by('prepare').onclick=download;by('form').onclick=()=>run(false);by('speak').onclick=()=>run(true);
let settings={};try{settings=JSON.parse(localStorage.getItem('tinyasr.settings.v1')||'{}')}catch{}
by('theme').value=settings.theme||'auto';
function theme(){if(by('theme').value==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=by('theme').value;}
by('theme').onchange=()=>{theme();try{localStorage.setItem('tinyasr.settings.v1',JSON.stringify({...settings,theme:by('theme').value}));}catch{}};
theme();update();updateControls();refreshAssets();
window.addEventListener('pagehide',()=>{worker?.terminate();if(audioURL)URL.revokeObjectURL(audioURL);});

