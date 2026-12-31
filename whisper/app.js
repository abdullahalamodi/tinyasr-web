(() => {
'use strict';
const $=id=>document.getElementById(id);
const CACHE='tinyasr-shell-v4', PREF='whisper-local-settings-v1', defaults={model:'tiny',language:'ar',threads:'4',task:'transcribe',timestamps:false,theme:'auto'};
let manifest=null, instance=0, loadedModel='', runtime=null, prepared=false, busy=false, downloading=false, recording=false, recorder=null, stream=null, input=null, objectURL='', segments=[], inferenceTimer=null, errors=[];
const fmt=n=>(n/1e6).toFixed(1)+' MB';
const abs=path=>new URL(path,location.href).href;
function loadPrefs(){try{return {...defaults,...JSON.parse(localStorage.getItem(PREF)||'{}')}}catch{return {...defaults}}}
function applyPrefs(p){for(const k of ['model','language','threads','task','theme']){if($(k).options&&!Array.from($(k).options).some(o=>o.value===p[k]))continue;$(k).value=p[k]??defaults[k]}$('timestamps').checked=!!p.timestamps;$('threads-value').textContent=$('threads').value;theme()}
function theme(){const val=$('theme').value;if(val==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=val}
function savePrefs(){try{localStorage.setItem(PREF,JSON.stringify({...Object.fromEntries(['model','language','threads','task','theme'].map(k=>[k,$(k).value])),timestamps:$('timestamps').checked}))}catch{}}
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error)}
function controls(){const ready=prepared&&!busy&&!downloading; $('prepare').disabled=!manifest||downloading||busy||recording||prepared; $('model').disabled=busy||downloading||recording;for(const k of ['language','threads','task','reset'])$(k).disabled=busy||downloading||recording;$('file').disabled=!ready||recording;$('file-label').dataset.disabled=String($('file').disabled);$('record').disabled=!ready;$('transcribe').disabled=!ready||!input||recording;for(const k of ['copy','export','clear'])$(k).disabled=busy||!$('output').value.trim()}
function currentFiles(){return [manifest.runtime,manifest.models[$('model').value]]}
async function missingFiles(){const cache=await caches.open(CACHE);const missing=[];for(const f of currentFiles())if(!(await cache.match(abs(f.path))))missing.push(f);return missing}
let sizeGeneration=0;
async function refreshSize(){if(!manifest)return;const generation=++sizeGeneration, selected=$('model').value;try{const missing=await missingFiles();if(generation!==sizeGeneration||selected!==$('model').value)return;const total=missing.reduce((a,f)=>a+f.bytes,0), full=currentFiles().reduce((a,f)=>a+f.bytes,0);$('size').textContent=total?fmt(total)+' تحميل متبقٍ · '+fmt(full)+' إجمالًا للنموذج وملفات التشغيل':'كل الملفات محفوظة محليًا · '+fmt(full);$('prepare').textContent=prepared?'جاهز للتفريغ':total?'تحميل '+fmt(total):'تشغيل الملفات المحفوظة';$('download-state').textContent=total?'يُحمّل النموذج المختار والمحرك فقط، دون النماذج الأخرى.':'لا يحتاج تنزيلًا جديدًا ما دامت الملفات في ذاكرة المتصفح.'}catch(e){$('size').textContent='يتعذر الوصول إلى التخزين المحلي.'}controls()}
async function verifiedDownload(file,progress){
 const cache=await caches.open(CACHE), url=abs(file.path);let hit=await cache.match(url);if(hit){progress(file.bytes);return}
 const response=await fetch(url,{headers:{'X-TinyASR-Download':'1'}});if(!response.ok)throw new Error('فشل تنزيل '+file.path+' ('+response.status+')');
 const reader=response.body.getReader(),chunks=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>file.bytes)throw Error('حجم الملف غير صحيح');chunks.push(value);progress(size)}
 if(size!==file.bytes)throw Error('لم يكتمل التنزيل');const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==file.sha256)throw Error('تعذر التحقق من سلامة الملف');
 const headers=new Headers(response.headers);headers.delete('content-encoding');headers.set('Content-Length',String(size));await cache.put(url,new Response(bytes,{headers}));
}
async function initializeRuntime(){
 if(runtime)return runtime;
 runtime=new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('تأخر تشغيل المحرك')),45000);
   const fail=e=>{clearTimeout(timeout);reject(Error(String(e||'تعذر تشغيل المحرك')))};
   window.Module={print:handleLine,printErr:handleLine,onRuntimeInitialized(){clearTimeout(timeout);resolve(window.Module)},onAbort:fail};
   const script=document.createElement('script');script.src=abs(manifest.runtime.path);script.onerror=()=>fail('تعذر تحميل محرك WASM');document.body.append(script);
 });
 try{return await runtime}catch(e){runtime=null;throw e}
}
function renderTranscript(){
 $('output').value=segments.map(s=>($('timestamps').checked?s.time+' ':'')+s.text).join($('timestamps').checked?'\n':' ').trim();controls()
}
function finish(ok=true){
 if(!busy)return;busy=false;clearTimeout(inferenceTimer);$('inference-progress').hidden=true;renderTranscript();
 status(ok?(segments.length?'تم التفريغ محليًا.':'اكتمل التفريغ دون العثور على كلام واضح.'):'تعذر إكمال التفريغ. '+(errors.at(-1)||''),!ok);controls()
}
function handleLine(raw){
 const s=String(raw);if(!busy)return;for(const line of s.split('\n')){
 const match=line.match(/^\s*\[(\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3})\]\s*(.*)$/);
 if(match&&match[2].trim()){segments.push({time:'['+match[1]+']',text:match[2].trim()});renderTranscript()}
 else if(/whisper_print_timings:.*total time\s*=/.test(line)){finish(!errors.length)}
 else if(/whisper_full.*(?:failed|error)|\bGGML_ASSERT\b|abort\(/i.test(line))errors.push(line.slice(0,140))
 }
}
async function prepare(){
 if(downloading||busy||prepared)return;
 if(!crossOriginIsolated){status('يتطلب Whisper متصفحًا حديثًا يدعم العزل وWASM SIMD. أعد تحميل الصفحة إذا لزم.',true);return}
 downloading=true;controls();$('download-progress').hidden=false;$('download-progress').value=0;
 try{const selected=$('model').value, files=currentFiles(),missing=await missingFiles(),total=missing.reduce((a,f)=>a+f.bytes,0);let done=0;
 for(const f of missing){await verifiedDownload(f,n=>{$('download-progress').max=total||1;$('download-progress').value=done+n;$('download-state').textContent=fmt(done+n)+' / '+fmt(total)});done+=f.bytes}
 status('تهيئة المحرك والنموذج…');const M=await initializeRuntime();
 if(instance){M.free(instance);instance=0;try{M.FS_unlink('whisper.bin')}catch{}}
 const cache=await caches.open(CACHE), model=await cache.match(abs(files[1].path));const bytes=new Uint8Array(await model.arrayBuffer());
 M.FS_createDataFile('/','whisper.bin',bytes,true,true);instance=M.init('whisper.bin');if(!instance)throw Error('تعذر تهيئة النموذج');
 loadedModel=selected;prepared=true;status('جاهز. اختر تسجيلًا أو ملفًا للتفريغ.');
 }catch(e){prepared=false;status(e.message||String(e),true)}finally{downloading=false;$('download-progress').hidden=true;await refreshSize();controls()}
}
function setInput(blob,name){input=blob;if(objectURL)URL.revokeObjectURL(objectURL);objectURL=URL.createObjectURL(blob);$('audio').src=objectURL;$('audio').hidden=false;$('input-state').textContent=name+' · '+fmt(blob.size);controls()}
async function decode(blob){
 if(blob.size>100*1024*1024)throw Error('الملف أكبر من 100 ميجابايت. قسّمه إلى مقاطع أصغر.');
 const ctx=new AudioContext();let buffer;try{buffer=await ctx.decodeAudioData(await blob.arrayBuffer())}finally{await ctx.close()}
 if(buffer.duration>900)throw Error('الحد الآمن لهذه الواجهة 15 دقيقة لكل مقطع. قسّم الملف ثم أعد المحاولة.');
 const out=new OfflineAudioContext(1,Math.ceil(buffer.duration*16000),16000);const source=out.createBufferSource();source.buffer=buffer;source.connect(out.destination);source.start();return (await out.startRendering()).getChannelData(0);
}
async function transcribe(){
 if(!prepared||!instance||!input||busy)return;busy=true;segments=[];errors=[];renderTranscript();$('inference-progress').hidden=false;status('تهيئة التسجيل…');controls();
 try{const pcm=await decode(input);status('جارٍ التفريغ محليًا…');const M=await runtime;const ret=M.full_default(instance,pcm,$('language').value,Number($('threads').value),$('task').value==='translate');if(ret!==0)throw Error('تعذر بدء التفريغ ('+ret+')');inferenceTimer=setTimeout(()=>{status('التفريغ يستغرق وقتًا طويلًا. اترك هذه الصفحة أو أعد تحميلها لإيقافه.')},180000)}catch(e){busy=false;$('inference-progress').hidden=true;status(e.message||String(e),true);controls()}
}
async function mic(){
 if(recording){recorder.stop();return}
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true});const chunks=[];recorder=new MediaRecorder(stream);recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>{recording=false;stream.getTracks().forEach(t=>t.stop());$('record').textContent='● تسجيل الصوت';setInput(new Blob(chunks,{type:recorder.mimeType||'audio/webm'}),'تسجيل الميكروفون');controls()};recorder.start();recording=true;$('record').textContent='■ إيقاف التسجيل';controls()}catch(e){status('تعذر الوصول إلى الميكروفون. '+e.message,true)}
}
$('prepare').onclick=prepare;$('transcribe').onclick=transcribe;$('record').onclick=mic;$('file').onchange=e=>{const f=e.target.files[0];if(f)setInput(f,f.name);e.target.value=''};
$('model').onchange=()=>{prepared=loadedModel===$('model').value&&instance>0;savePrefs();refreshSize();status(prepared?'جاهز للتفريغ.':'حمّل أو شغّل النموذج المختار أولًا.');controls()};
for(const id of ['language','task','theme','timestamps'])$(id).onchange=()=>{theme();savePrefs();renderTranscript()};
$('threads').oninput=()=>{$('threads-value').textContent=$('threads').value;savePrefs()};
$('reset').onclick=()=>{applyPrefs(defaults);savePrefs();prepared=loadedModel===$('model').value&&instance>0;renderTranscript();refreshSize();controls()};
$('clear').onclick=()=>{segments=[];renderTranscript()};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('output').value);status('تم نسخ النص.')}catch{status('حدد النص وانسخه يدويًا.')}};
$('export').onclick=()=>{const u=URL.createObjectURL(new Blob([$('output').value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='whisper-transcript.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
applyPrefs(loadPrefs());controls();
(async()=>{try{if('serviceWorker' in navigator){await navigator.serviceWorker.register('../sw.js');await navigator.serviceWorker.ready;if(!crossOriginIsolated&&!sessionStorage.getItem('whisper-reloaded')){sessionStorage.setItem('whisper-reloaded','1');location.reload();return}}manifest=await (await fetch('./manifest.json')).json();await refreshSize();if(!crossOriginIsolated)status('هذا المتصفح لا يوفّر العزل المطلوب. استخدم Chrome أو متصفحًا حديثًا.',true)}catch(e){status('تعذر تجهيز الصفحة: '+e.message,true)}})();
})();