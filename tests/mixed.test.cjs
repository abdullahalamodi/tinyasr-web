const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),zlib=require('node:zlib');
const manifest=JSON.parse(fs.readFileSync('mixed/manifest.json','utf8'));
const html=fs.readFileSync('mixed/index.html','utf8'),app=fs.readFileSync('mixed/app.js','utf8'),worker=fs.readFileSync('mixed/worker.js','utf8');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
test('exact compressed assets match pinned manifest and upstream voice model',()=>{
  let total=0;
  for(const entry of manifest.files){
    const file=fs.readFileSync('mixed/'+entry.path);
    assert.equal(file.length,entry.bytes);
    assert.equal(digest(file),entry.sha256);
    total+=entry.bytes;
  }
  assert.equal(total,13597250);
  const model=fs.readFileSync('mixed/models/voice.onnx.gz');
  assert.equal(model.length,6584727);
  assert.equal(digest(zlib.gunzipSync(model)),'e24965f402bce6181a86490e6dbf1aab8c6b9d85e1abf86cbc7b30a7c5d9855e');
});
test('only explicit download loads assets; runtime and diacritizer run locally',()=>{
  assert.match(html,/id="prepare"[^>]*disabled/);
  assert.match(html,/id="speak"[^>]*disabled/);
  assert.match(app,/X-TinyASR-Download/);
  assert.match(app,/crypto\.subtle\.digest/);
  assert.match(app,/new DecompressionStream/);
  assert.match(app,/new Worker\(/);
  assert.ok(!html.includes('src="runtime/'));
  assert.ok(!worker.includes('https://'));
});
test('mixed workspace preserves two voice choices and distinct shaping controls',()=>{
  assert.match(html,/id="voice"/);
  assert.match(html,/value="0"/);
  assert.match(html,/value="1"/);
  for(const id of ['speed','pitch','intonation','marked','case-ending'])assert.ok(html.includes('id="'+id+'"'));
  assert.match(app,/TashkeelKitab/);
});
