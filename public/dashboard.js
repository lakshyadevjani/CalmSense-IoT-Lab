'use strict';
const sim=window.CalmSimulation,$=id=>document.getElementById(id), demo=location.pathname==='/demo';
let data=null,sequence=0,running=false,busy=false,timer=null;
const labelFor=key=>key==='stressIndex'?'Stress index':sim.metrics[key].label;
const unitFor=key=>key==='stressIndex'?'/100':sim.metrics[key].unit;
async function api(path,method='GET',body){
 const opts={method,credentials:'same-origin',headers:{'X-CalmSense-Request':'1'}};
 if(body!==undefined){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body);}
 const r=await fetch('/api/'+path,opts);
 if(r.status===401){location.assign('/index.html');throw new Error('Session expired.');}
 if(!r.ok)throw new Error('Request failed ('+r.status+'). Please retry.');
 return r.json();
}
function controls(){
 $('toggle').disabled=!data||busy;$('sample').disabled=!data||busy||running;
 $('toggle').textContent=running?'Pause simulation':'Start simulation';$('scenario').disabled=busy;
 $('reset').disabled=busy;$('export').disabled=!data?.history.length;
 $('state').textContent=running?'Simulation running':data?'Simulation paused':'Unavailable';
 $('indicator').classList.toggle('active',running);
}
const num=(n,k)=>n.toFixed(k==='hr'||k==='spo2'?0:1);
function render(){
 const r=data.current,s=sim.score(r);
 for(const k of Object.keys(sim.metrics))$(k).textContent=num(r[k],k);
 $('index').textContent=s.index;$('band').textContent=s.band;
 const container=$('contributions');container.replaceChildren();
 for(const [k,m] of Object.entries(sim.metrics)){
  const row=document.createElement('div');row.className='contribution';
  const label=document.createElement('span'),value=document.createElement('span'),bar=document.createElement('progress');
  label.textContent=m.label;value.textContent=s.contributions[k].toFixed(1)+' / '+m.weight;
  bar.max=m.weight;bar.value=s.contributions[k];bar.setAttribute('aria-label',m.label+' score contribution');
  row.append(label,value,bar);container.append(row);
 }
 const tbody=$('rows');tbody.replaceChildren();
 for(const record of [...data.history].reverse()){
  const tr=document.createElement('tr');
  for(const v of [record.timestamp?.slice(11,19)||'—',sim.scenarios[record.scenario]||'Legacy simulation',num(record.hr,'hr'),num(record.gsr,'gsr'),num(record.spo2,'spo2'),num(record.temp,'temp'),record.stressIndex]){
   const td=document.createElement('td');td.textContent=v;tr.append(td);
  }
  tbody.append(tr);
 }
 $('count').textContent=data.history.length+' shown'+(demo?' · browser-only synthetic data':' · '+(data.historyCount||0)+' retained on server')+' · latest 30';
 chart();controls();
}
function chart(){
 if(!data)return;
 const canvas=$('chart'),ctx=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
 if(!w||!h)return;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.scale(dpr,dpr);
 const k=$('metric').value,points=data.history.map(r=>r[k]),color=sim.metrics[k]?.color||'#62d5c3',left=44,right=w-16,top=16,bottom=h-29;
 const min=k==='stressIndex'?0:Math.min(...points)-2,max=k==='stressIndex'?100:Math.max(...points)+2;
 ctx.font='11px system-ui';ctx.lineWidth=1;ctx.fillStyle='#b0bfcb';ctx.textAlign='right';
 if(points.length===0){ctx.textAlign='center';ctx.fillText('Sample a signal to begin',w/2,h/2);$('chartSummary').textContent='No recorded readings.';return;}
 for(let i=0;i<=4;i++){
  const y=top+i*(bottom-top)/4,v=max-i*(max-min)/4;
  ctx.strokeStyle='#34414f';ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.fillText(Number(v.toFixed(1)),left-8,y+4);
 }
 const xs=i=>left+(right-left)*i/Math.max(1,points.length-1),ys=v=>bottom-(v-min)/(max-min)*(bottom-top);
 ctx.beginPath();points.forEach((v,i)=>i?ctx.lineTo(xs(i),ys(v)):ctx.moveTo(xs(i),ys(v)));ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.stroke();
 points.forEach((v,i)=>{ctx.beginPath();ctx.arc(xs(i),ys(v),2.6,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();});
 ctx.fillStyle='#b0bfcb';ctx.textAlign='left';ctx.fillText(data.history[0].timestamp.slice(11,19),left,h-6);ctx.textAlign='right';ctx.fillText(data.history.at(-1).timestamp.slice(11,19),right,h-6);
 $('chartSummary').textContent=labelFor(k)+' · '+points.length+' samples · last '+points.at(-1)+' '+unitFor(k);
 canvas.setAttribute('aria-label',$('chartSummary').textContent);
}
function stop(){running=false;clearInterval(timer);timer=null;}
function error(e){stop();$('message').textContent=e.message;controls();}
async function sample(){
 if(!data||busy)return;busy=true;controls();
 try{
  const reading=sim.sampleAt(sequence++,$('scenario').value);
  if(demo){const current=sim.normalized(reading,new Date().toISOString());data={current,history:[...data.history,current].slice(-30),deviceConnected:true};}
  else{
   if(!data.deviceConnected){await api('device','POST',{connected:true});data.deviceConnected=true;}
   const result=await api('readings','POST',reading);data.current=result.current;
   data.history=[...data.history,result.current].slice(-30);data.historyCount=Math.min(100,(data.historyCount||0)+1);
   if(!running){await api('device','POST',{connected:false});data.deviceConnected=false;data.current.deviceConnected=false;}
  }
  $('message').textContent=demo?'Sample generated locally. No data sent.':'Sample saved to private reading log.';render();
 }catch(e){error(e);}finally{busy=false;controls();}
}
$('toggle').addEventListener('click',async()=>{
 if(busy||!data)return;
 if(running){stop();busy=true;controls();try{if(!demo)await api('device','POST',{connected:false});data.deviceConnected=false;$('message').textContent='Paused. No more samples will be generated.';}catch(e){error(e);}finally{busy=false;controls();}return;}
 running=true;controls();await sample();if(running)timer=setInterval(sample,1000);
});
$('sample').addEventListener('click',sample);
$('reset').addEventListener('click',()=>{if(!demo||busy)return;stop();data=sim.fixture();sequence=18;$('scenario').value='baseline';$('message').textContent='Demo restored to synthetic fixture.';render();});
$('metric').addEventListener('change',chart);window.addEventListener('resize',chart);
$('logout').addEventListener('click',async()=>{stop();try{if(!demo){await api('device','POST',{connected:false});await api('logout','POST');}location.assign('/index.html');}catch(e){error(e);}});
$('export').addEventListener('click',()=>{
 const rows=[['timestamp_utc','scenario','source','hr_bpm','gsr_uS','spo2_percent','temp_C','stress_index'],...data.history.map(r=>[r.timestamp,r.scenario,'simulation',r.hr,r.gsr,r.spo2,r.temp,r.stressIndex])];
 const url=URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\n')+'\n'],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='calmsense-simulated-readings.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
(async()=>{
 $('mode').textContent=demo?'Browser demo':'Private operator';$('reset').hidden=!demo;$('logout').hidden=demo;$('loginLink').hidden=!demo||document.body.hasAttribute('data-demo-only');
 try{
  data=demo?sim.fixture():await api('readings');sequence=demo?18:(data.historyCount||0);
  // Never start sampling until the operator explicitly requests it.
  if(!demo&&data.deviceConnected){await api('device','POST',{connected:false});data.deviceConnected=false;}
  $('message').textContent=demo?'Synthetic fixture loaded; all interactions stay in this browser.':'Private log loaded. Start sampling when ready.';render();
 }catch(e){error(e);}
})();
