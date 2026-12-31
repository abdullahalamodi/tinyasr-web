const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('tts/index.html','utf8'), app=fs.readFileSync('tts/app.js','utf8'), worker=fs.readFileSync('tts/worker.js','utf8');
test('MSA male assistant and second model-card example are the defaults',()=>{
 assert.match(html,/<option value="1" selected>مساعد — رجل/);
 assert.match(html,/تقع مدينة القاهرة على ضفاف نهر النيل، وهي من أكبر المدن في العالم العربي\./);
 assert.match(app,/model:'full',voice:'1',speed:'1',pitch:'0',intonation:'1',diacritizer:'compact'/);
});
test('all publicly available variants and eight voices use repository-local ONNX models',()=>{
 for(const id of ['full','micro','nano','pico','femto','atto']){
  assert.ok(html.includes('value="'+id+'"'));
  const root='tts/models/'+(id==='full'?'':id+'/');
  const meta=JSON.parse(fs.readFileSync(root+'model.json'));
  assert.deepEqual(meta.voices,['a000','am6','nf2','nm2','sf1','sm3','pf4','pm2']);
  assert.ok(fs.statSync(root+'model.onnx').size>1e6);
 }
 for(const p of ['catt-encoder.onnx','catt-decoder.onnx'])assert.ok(fs.statSync('tts/models/'+p).size>1e7);
 assert.match(worker,/executionProviders:\['wasm'\]/);
 assert.ok(!worker.includes('https://'));
});
test('settings and navigation are available without loading TTS inference in ASR',()=>{
 for(const name of ['model','voice','speed','pitch','intonation','speak','download','reset','diacritizer'])assert.ok(html.includes('id="'+name+'"'));
 assert.match(fs.readFileSync('index.html','utf8'),/href="\.\/tts\/"[^>]*>النص إلى صوت/);
 assert.ok(!fs.readFileSync('index.html','utf8').includes('tts/worker.js'));
});
test('model transfer is explicitly gated and listed in an exact-size manifest',()=>{
 const manifest=JSON.parse(fs.readFileSync('tts/manifest.json'));
 for(const list of Object.values(manifest))for(const f of list)assert.equal(fs.statSync('tts/'+f.path).size,f.bytes);
 assert.equal(manifest.full.reduce((s,f)=>s+f.bytes,0),21374796);
 assert.ok(manifest.compact.reduce((s,f)=>s+f.bytes,0)<28e6);
 assert.match(html,/id="prepare"[^>]*disabled/);
 assert.match(html,/id="speak"[^>]*disabled/);
 assert.match(app,/X-TinyASR-Download/);
 assert.match(worker,/presets.has\(input\)/);
 const asr=fs.readFileSync('index.html','utf8');assert.match(asr,/id="asr-prepare"/);assert.match(asr,/await gateASR\(\)/);
});
