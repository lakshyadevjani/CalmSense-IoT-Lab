'use strict';
const form=document.getElementById('loginForm'),msg=document.getElementById('message');
form.addEventListener('submit',async e=>{
 e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;msg.textContent='Signing in…';
 const pwd=document.getElementById('password');
 try{
  const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json','X-CalmSense-Request':'1'},body:JSON.stringify({username:document.getElementById('username').value,password:pwd.value}),credentials:'same-origin'});
  if(!r.ok)throw new Error(r.status===429?'Too many attempts. Try again later.':'Sign-in failed. Check your credentials.');
  pwd.value='';location.assign('/dashboard.html');
 }catch(error){pwd.value='';msg.textContent=error.message;btn.disabled=false;}
});
