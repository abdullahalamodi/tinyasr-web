const by=id=>document.getElementById(id);
const defaultText='تقع مدينة القاهرة على ضفاف نهر النيل، وهي من أكبر المدن في العالم العربي.';
const examples=[
 'مرحبًا بكم، هذا نموذج صغير لتحويل النص إلى كلام باللغة العربية الفصحى.',
 defaultText,
 'هل يمكنك أن تخبرني عن حالة الطقس غدًا؟ أريد أن أخرج في نزهة مع أصدقائي.',
 'يبلغ عدد سكان المدينة مليوني شخص ويشكّل الشباب أكثر من ثلث السكان.',
 'العلم نور، والجهل ظلام. ومن جدّ وجد، ومن زرع حصد.'
];
const inputs=['model','voice','speed','pitch','intonation'];
const defaults={model:'full',voice:'1',speed:'1',pitch:'0',intonation:'1'};
function update(){by('count').textContent=by('text').value.length+' / 3000';by('speed-value').textContent=Number(by('speed').value).toFixed(2)+'×';by('pitch-value').textContent=by('pitch').value;by('intonation-value').textContent=Number(by('intonation').value).toFixed(1);}
for(const id of inputs)by(id).addEventListener('input',update);
by('text').addEventListener('input',update);
examples.forEach((sample,i)=>{const b=document.createElement('button');b.type='button';b.textContent='مثال '+(i+1);b.title=sample;b.onclick=()=>{by('text').value=sample;update()};by('examples').append(b)});
by('reset').onclick=()=>{for(const [id,v] of Object.entries(defaults))by(id).value=v;update()};
by('clear').onclick=()=>{by('text').value='';update();by('text').focus()};
let settings={};try{settings=JSON.parse(localStorage.getItem('tinyasr.settings.v1')||'{}')}catch{}
by('theme').value=settings.theme||'auto';
function theme(){if(by('theme').value==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=by('theme').value;}
by('theme').onchange=()=>{theme();try{localStorage.setItem('tinyasr.settings.v1',JSON.stringify({...settings,theme:by('theme').value}))}catch{}};
theme();update();
const cacheReady=('serviceWorker' in navigator&&isSecureContext)
 ? navigator.serviceWorker.register('../sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null)
 : Promise.resolve(null);
let worker, audioURL;
function wav(pcm,rate){const b=new ArrayBuffer(44+pcm.length*2),v=new DataView(b);const str=(s,o)=>[...s].forEach((x,i)=>v.setUint8(o+i,x.charCodeAt(0)));str('RIFF',0);v.setUint32(4,b.byteLength-8,true);str('WAVEfmt ',8);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str('data',36);v.setUint32(40,pcm.length*2,true);for(let i=0;i<pcm.length;i++)v.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,pcm[i]))*32767),true);return new Blob([b],{type:'audio/wav'})}
function busy(flag){for(const id of ['speak','text','clear','reset',...inputs])by(id).disabled=flag;for(const b of by('examples').children)b.disabled=flag;by('progress').hidden=!flag;by('speak').textContent=flag?'جارٍ التوليد…':'توليد الصوت'}
function fail(text){busy(false);by('status').className='error';by('status').textContent='تعذر توليد الصوت: '+text;worker?.terminate();worker=null;}
function receive({data:m}){
 if(m.type==='status'){by('status').textContent=m.text;by('status').className='';if(m.progress===null)by('progress').removeAttribute('value');else by('progress').value=m.progress;}
 else if(m.type==='error')fail(m.text);
 else if(m.type==='result'){
  const pcm=new Float32Array(m.pcm);if(audioURL)URL.revokeObjectURL(audioURL);
  audioURL=URL.createObjectURL(wav(pcm,m.rate));by('player').src=audioURL;by('download').href=audioURL;by('marked').textContent=m.marked;by('metrics').textContent=(pcm.length/m.rate).toFixed(1)+' ثانية من الصوت · '+m.elapsed.toFixed(1)+' ثانية للتوليد';by('result').hidden=false;by('status').textContent='تم توليد الصوت محليًا. يمكنك الاستماع إليه أو تنزيله.';busy(false);by('player').play().catch(()=>{});
 }
}
by('speak').onclick=async()=>{const text=by('text').value.trim();if(!/[ء-ي]/.test(text)){by('status').textContent='اكتب نصًا عربيًا أولًا.';return;}busy(true);by('status').className='';by('status').textContent='جارٍ تجهيز النموذج…';try{await Promise.race([cacheReady,new Promise(resolve=>setTimeout(resolve,4000))]);if(!worker){worker=new Worker('./worker.js');worker.onmessage=receive;worker.onerror=e=>fail(e.message)}worker.postMessage({type:'speak',text,...Object.fromEntries(inputs.map(id=>[id,by(id).value]))});}catch(e){fail(e.message)}};
