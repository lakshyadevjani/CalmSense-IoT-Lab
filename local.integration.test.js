const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{randomBytes}=require('node:crypto'),{hashPassword}=require('./security'),s=require('./public/simulation');
async function launch(t,demo=false){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'calm-local-'));const socket=net.createServer();await new Promise(ok=>socket.listen(0,'127.0.0.1',ok));const port=socket.address().port;await new Promise(ok=>socket.close(ok));
 const password=randomBytes(16).toString('hex'),env={...process.env,HOST:'127.0.0.1',PORT:String(port),NODE_ENV:'development',MONGODB_URI:'',SESSION_SECRET:randomBytes(32).toString('hex'),ADMIN_USERNAME:'operator',ADMIN_PASSWORD_HASH:hashPassword(password),DATA_FILE:path.join(dir,'data.json')};
 const p=spawn(process.execPath,['server.js',...(demo?['--demo']:[])],{cwd:__dirname,env,stdio:'ignore'});t.after(async()=>{if(p.exitCode===null&&p.signalCode===null){const done=once(p,'exit');p.kill();await done;}fs.rmSync(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+port;for(let i=0;i<100;i++){try{if((await fetch(base+'/demo')).ok)return {base,password,file:env.DATA_FILE};}catch{}await new Promise(ok=>setTimeout(ok,50));}assert.fail('server did not start');
}
test('private API auth, CSRF, validated writes, pause and logout',async t=>{
 const {base,password}=await launch(t);let cookie='';
 const request=(p,method='GET',body,extra={})=>fetch(base+p,{method,headers:{Cookie:cookie,'X-CalmSense-Request':'1',...(body===undefined?{}:{'Content-Type':'application/json'}),...extra},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
 const demo=await request('/demo');assert.equal(demo.status,200);assert.match(demo.headers.get('content-security-policy'),/script-src 'self'/);assert.doesNotMatch(await demo.text(),/data-demo-only/);
 assert.equal((await request('/api/readings')).status,401);
 assert.equal((await request('/dashboard.html')).status,302);
 assert.equal((await request('/api/login','POST',{username:'operator',password},{Origin:'https://example.invalid'})).status,403);
 assert.equal((await request('/api/login','POST',{username:'operator',password:'wrong'})).status,401);
 const login=await request('/api/login','POST',{username:'operator',password});assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/HttpOnly/i);cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await request('/api/readings','POST',s.sampleAt(1))).status,409);
 assert.equal((await request('/api/device','POST',{connected:true},{'X-CalmSense-Request':'0'})).status,403);
 assert.equal((await request('/api/device','POST',{connected:true})).status,200);
 assert.equal((await request('/api/readings','POST',{...s.sampleAt(1),hr:999})).status,400);
 const result=await request('/api/readings','POST',{...s.sampleAt(1),stressIndex:900});assert.equal(result.status,200);assert.equal((await result.json()).current.stressIndex,s.score(s.sampleAt(1)).index);
 assert.equal((await request('/api/device','POST',{connected:false})).status,200);
 assert.equal((await request('/api/readings','POST',s.sampleAt(1))).status,409);
 assert.equal((await request('/api/logout','POST')).status,200);assert.equal((await request('/api/readings')).status,401);
});
test('standalone demo exposes no private API and performs no disk writes',async t=>{
 const {base,file}=await launch(t,true);const demo=await fetch(base+'/demo');assert.equal(demo.status,200);assert.match(await demo.text(),/<body data-demo-only>/);
 assert.equal((await fetch(base+'/api/readings')).status,404);assert.equal((await fetch(base+'/assets/simulation.js')).status,200);assert.equal(fs.existsSync(file),false);
});
