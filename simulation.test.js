const test=require('node:test'),assert=require('node:assert/strict'),s=require('./public/simulation');
test('original four weighted components and index',()=>{
 const v={hr:90,gsr:7.5,spo2:94,temp:37,deviceConnected:true};
 assert.equal(s.score(v).index,50);assert.deepEqual(s.score(v).contributions,{hr:15,gsr:17.5,spo2:10,temp:7.5});
 assert.equal(s.score({hr:140,gsr:30,spo2:70,temp:41}).index,100);
 assert.equal(s.score({hr:50,gsr:0,spo2:100,temp:35}).index,0);
});
test('deterministic, bounded scenarios and fixture provenance',()=>{
 for(const scenario of Object.keys(s.scenarios))for(let i=0;i<100;i++){
  const a=s.sampleAt(i,scenario);assert.deepEqual(a,s.sampleAt(i,scenario));assert(s.validReading(a));
 }
 const f=s.fixture();assert.equal(f.history.length,18);assert(f.history.every(r=>r.source==='simulation'&&r.stressIndex===s.score(r).index));
 assert.equal(s.validReading({...f.current,scenario:'other'}),false);
});
