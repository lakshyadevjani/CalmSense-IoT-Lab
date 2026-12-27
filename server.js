const express=require('express');
const session=require('express-session');
const MongoStoreModule=require('connect-mongo');
const MongoStore=MongoStoreModule.default||MongoStoreModule.MongoStore||MongoStoreModule;
const path=require('node:path');
const fs=require('node:fs');
const {verifyPassword,fixedWindowLimiter}=require('./security');
const {openStore}=require('./storage');
const {observations}=require('./public/simulation');

const app=express(), PORT=Number(process.env.PORT||8000), host=process.env.HOST||'127.0.0.1';
const demoOnly=process.argv.includes('--demo');
const prod=process.env.NODE_ENV==='production';
app.disable('x-powered-by');
if(process.env.TRUST_PROXY==='1')app.set('trust proxy',1);
app.use((req,res,next)=>{
 res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
 next();
});
const send=(res,file)=>res.sendFile(path.join(__dirname,file));
for(const asset of ['simulation.js','dashboard.js','login.js','dashboard.css'])app.get('/assets/'+asset,(req,res)=>send(res,'public/'+asset));
// The public-only service must not advertise an unavailable operator login.
const publicDashboard=demoOnly?fs.readFileSync(path.join(__dirname,'dashboard.html'),'utf8').replace('<body>','<body data-demo-only>'):null;
app.get('/demo',(req,res)=>demoOnly?res.type('html').send(publicDashboard):send(res,'dashboard.html'));
if(demoOnly){
 app.get(['/','/index.html'],(req,res)=>res.redirect('/demo'));
 app.use((req,res)=>res.status(404).json({error:'Demo mode has no private API'}));
 app.listen(PORT,host,()=>console.log('CalmSense demo listening on port',PORT));
}else{
 const SESSION_SECRET=process.env.SESSION_SECRET,ADMIN_USERNAME=process.env.ADMIN_USERNAME,ADMIN_PASSWORD_HASH=process.env.ADMIN_PASSWORD_HASH,MONGODB_URI=process.env.MONGODB_URI||null;
 if(!SESSION_SECRET||SESSION_SECRET.length<32||!ADMIN_USERNAME||!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(ADMIN_PASSWORD_HASH||''))throw new Error('Set SESSION_SECRET (32+ characters), ADMIN_USERNAME and ADMIN_PASSWORD_HASH.');
 if(prod&&!MONGODB_URI)throw new Error('Production requires MONGODB_URI for session storage.');
 const dataStore=openStore(path.resolve(process.env.DATA_FILE||path.join(__dirname,'data','data.json')));
 app.use('/api',(req,res,next)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){
   if(req.get('X-CalmSense-Request')!=='1'||req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Missing or cross-site request verification'});
   const origin=req.get('Origin');
   if(origin&&origin!==(process.env.APP_ORIGIN||req.protocol+'://'+req.get('host')))return res.status(403).json({error:'Origin rejected'});
   if(!req.is('application/json')&&req.path!=='/logout')return res.status(415).json({error:'JSON required'});
  }
  next();
 });
 app.use('/api',express.json({limit:'16kb',inflate:false}));
 const sessionConfig={name:'calmsense.sid',secret:SESSION_SECRET,resave:false,saveUninitialized:false,cookie:{secure:prod,httpOnly:true,sameSite:'strict',maxAge:24*60*60*1000}};
 if(MONGODB_URI){
  sessionConfig.store=MongoStore.create({mongoUrl:MONGODB_URI,touchAfter:24*3600});
  sessionConfig.store.on('error',()=>console.error('Session store unavailable'));
  console.log('Using MongoDB for session store');
 }
 app.use(session(sessionConfig));
 const requireAuth=(req,res,next)=>req.session?.authenticated?next():res.status(401).json({error:'unauthorized'});
 const mutationLimit=fixedWindowLimiter(120,60000);
 app.post('/api/login',fixedWindowLimiter(8,15*60*1000),(req,res)=>{
  const {username,password}=req.body||{};
  const valid=verifyPassword(password,ADMIN_PASSWORD_HASH);
  if(username!==ADMIN_USERNAME||!valid)return res.status(401).json({success:false,message:'Invalid credentials'});
  req.session.regenerate(err=>{
   if(err)return res.status(500).json({error:'Login unavailable'});
   req.session.authenticated=true;req.session.user=ADMIN_USERNAME;
   req.session.save(error=>error?res.status(500).json({error:'Login unavailable'}):res.json({success:true,user:ADMIN_USERNAME}));
  });
 });
 app.post('/api/logout',requireAuth,(req,res)=>{
  req.session.destroy(err=>{
   if(err)return res.status(500).json({error:'Logout unavailable'});
   res.clearCookie('calmsense.sid',{path:'/',httpOnly:true,sameSite:'strict',secure:prod});
   res.json({success:true});
  });
 });
 app.get('/api/auth',(req,res)=>res.json({authenticated:!!req.session.authenticated,user:req.session.user||null}));
 app.get('/api/readings',requireAuth,(req,res)=>{const data=dataStore.get();res.json({...data,alerts:observations(data.current)});});
 app.post('/api/readings',requireAuth,mutationLimit,(req,res)=>res.json({success:true,current:dataStore.record(req.body)}));
 app.post('/api/device',requireAuth,mutationLimit,(req,res)=>{
  if(typeof req.body?.connected!=='boolean')return res.status(400).json({error:'Invalid device state'});
  res.json({success:true,deviceConnected:dataStore.device(req.body.connected)});
 });
 app.get(['/','/index.html'],(req,res)=>send(res,'index.html'));
 app.get('/dashboard.html',(req,res)=>req.session.authenticated?send(res,'dashboard.html'):res.redirect('/index.html'));
 app.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  const status=[400,403,409,413,415].includes(err.status)?err.status:500;
  if(status===500)console.error('Request failed');
  res.status(status).json({error:status===409?'Simulation is disabled':status===400?'Invalid reading or request':status===413?'Payload too large':status===415?'Unsupported request format':'Request failed'});
 });
 app.listen(PORT,host,()=>console.log('CalmSense listening on port',PORT));
}
