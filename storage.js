const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {validReading,normalized,score}=require('./public/simulation');
const MAX_HISTORY=100;
const DEFAULT=()=>normalized({hr:78,gsr:5.4,spo2:96,temp:36.8,deviceConnected:false});
function previous(r){
 if(!validReading(r))return null;
 const stamp=typeof r.timestamp==='string'&&Number.isFinite(Date.parse(r.timestamp))?new Date(r.timestamp).toISOString():null;
 return normalized(r,stamp);
}
function openStore(file){
 const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true,mode:0o700});
 let state;
 try{
  const raw=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Array.isArray(raw.readings))throw new Error('Unrecognized data format');
  const readings=raw.readings.map(previous).filter(r=>r&&r.timestamp).slice(-MAX_HISTORY);
  const current=previous(raw.current)||{...(readings.at(-1)||DEFAULT()),deviceConnected:false};
  state={current,readings};
  // Do not rewrite legacy records on startup; normalization happens only on explicit writes.
 }catch(err){
  if(err.code!=='ENOENT')throw new Error('Stored readings could not be loaded; preserve the file and inspect offline.',{cause:err});
  state={current:DEFAULT(),readings:[]};
 }
 function persist(next){
  const tmp=path.join(dir,'.calmsense-'+randomUUID()+'.tmp');
  let fd;
  try{
   fd=fs.openSync(tmp,'wx',0o600);fs.writeFileSync(fd,JSON.stringify(next,null,2),'utf8');fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
   fs.renameSync(tmp,file);state=next;
  }finally{if(fd!==undefined)fs.closeSync(fd);fs.rmSync(tmp,{force:true});}
 }
 return {
  get(){const current={...state.current};return {current,history:state.readings.slice(-30).map(r=>({...r})),deviceConnected:current.deviceConnected,status:{scoreBand:score(current).band},historyCount:state.readings.length};},
  device(enabled){persist({current:{...state.current,deviceConnected:enabled},readings:state.readings});return enabled;},
  record(r){
   if(!validReading(r))throw Object.assign(new Error('Invalid reading payload'),{status:400});
   if(!state.current.deviceConnected||r.deviceConnected!==true)throw Object.assign(new Error('Simulation is disabled'),{status:409});
   const current=normalized(r,new Date().toISOString());
   persist({current,readings:[...state.readings,current].slice(-MAX_HISTORY)});
   return current;
  }
 };
}
module.exports={openStore};
