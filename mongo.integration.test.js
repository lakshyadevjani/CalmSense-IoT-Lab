const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const net = require('node:net');
const { MongoClient } = require('mongodb');
const { hashPassword } = require('./security');

test('real MongoDB session survives a server restart and is revoked by logout', {timeout: 90000}, async t => {
  const db = 'calmsense_ci_' + randomBytes(8).toString('hex');
  const uri = 'mongodb://127.0.0.1:27017/' + db;
  const mongo = new MongoClient(uri, {serverSelectionTimeoutMS: 8000});
  const dir = await mkdtemp(join(tmpdir(), 'calmsense-ci-'));
  const children = new Set();
  let connected = false;
  async function stop(child) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    children.delete(child);
  }
  t.after(async () => {
    for (const p of children) await stop(p);
    try { if (connected) await mongo.db(db).dropDatabase(); }
    finally { await mongo.close(); await rm(dir, {recursive:true, force:true}); }
  });
  await mongo.connect(); connected = true; // no fallback or mocked database
  const socket = net.createServer();
  await new Promise((ok, no) => socket.once('error', no).listen(0, '127.0.0.1', ok));
  const port = socket.address().port;
  await new Promise(ok => socket.close(ok));
  const password = randomBytes(24).toString('hex');
  const env = {...process.env, HOST:'127.0.0.1', PORT:String(port),
    NODE_ENV:'production', TRUST_PROXY:'1', MONGODB_URI:uri,
    SESSION_SECRET:randomBytes(32).toString('hex'), ADMIN_USERNAME:'ci-operator',
    ADMIN_PASSWORD_HASH:hashPassword(password), DATA_FILE:join(dir, 'readings.json')};
  const base = 'http://127.0.0.1:' + port;
  let cookie = '';
  async function request(path, method='GET', body) {
    const headers = {'X-Forwarded-Proto':'https','X-CalmSense-Request':'1'};
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(base+path, {method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(5000)});
  }
  async function start() {
    const p = spawn(process.execPath, ['server.js'], {cwd:__dirname,env,stdio:'ignore'});
    children.add(p);
    const deadline = Date.now()+15000;
    while (Date.now()<deadline && p.exitCode===null) {
      try { if ((await request('/api/auth')).ok) return p; } catch {}
      await new Promise(ok=>setTimeout(ok,100));
    }
    assert.fail('CalmSense did not start with MongoDB');
  }
  let child = await start();
  assert.equal((await request('/api/readings')).status,401);
  const login = await request('/api/login','POST',{username:'ci-operator',password});
  assert.equal(login.status,200);
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /; Secure/i); assert.match(setCookie, /; HttpOnly/i);
  cookie = setCookie.split(';')[0];
  assert.equal(await mongo.db(db).collection('sessions').countDocuments(),1);
  assert.equal((await request('/api/readings','POST',{hr:80,gsr:5,spo2:98,temp:37,deviceConnected:true})).status,409);
  assert.equal((await request('/api/device','POST',{connected:true})).status,200);
  assert.equal((await request('/api/readings','POST',{hr:80,gsr:5,spo2:98,temp:37,deviceConnected:true})).status,200);
  assert.equal((await request('/api/device','POST',{connected:false})).status,200);
  await stop(child); child = await start();
  assert.equal((await request('/api/auth')).status,200);
  assert.equal((await (await request('/api/auth')).json()).authenticated,true);
  const readings = await (await request('/api/readings')).json();
  assert.equal(readings.current.hr,80);
  assert.equal((await request('/api/logout','POST')).status,200);
  assert.equal(await mongo.db(db).collection('sessions').countDocuments(),0);
  assert.equal((await request('/api/readings')).status,401);
});
