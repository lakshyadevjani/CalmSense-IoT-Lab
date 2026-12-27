const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {openStore}=require('./storage'),s=require('./public/simulation');
test('paused device rejects writes; server scores and bounds persistent history',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'calm-storage-')),file=path.join(dir,'readings.json');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const store=openStore(file);assert.equal(fs.existsSync(file),false);
 assert.throws(()=>store.record(s.sampleAt(0)),{status:409});
 store.device(true);
 const r=store.record({...s.sampleAt(0),stressIndex:999,timestamp:'forged',source:'hardware'});
 assert.equal(r.stressIndex,s.score(r).index);assert.equal(r.source,'simulation');assert.notEqual(r.timestamp,'forged');
 for(let i=0;i<105;i++)store.record(s.sampleAt(i));
 store.device(false);const reload=openStore(file);assert.equal(reload.get().historyCount,100);assert.equal(reload.get().history.length,30);assert.equal(reload.get().deviceConnected,false);
 assert.throws(()=>reload.record(s.sampleAt(1)),{status:409});
 if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o777,0o600);
});
test('corruption fails closed without overwriting',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'calm-corrupt-')),file=path.join(dir,'data.json');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.writeFileSync(file,'broken');assert.throws(()=>openStore(file),/preserve the file/);assert.equal(fs.readFileSync(file,'utf8'),'broken');
});
