const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {Engine,settings,DEFAULTS}=require('./public/core.js');
const {Bridge,parseChat}=require('./bridge.cjs');
const ROOT=__dirname,DATA=process.env.RANK_DATA_DIR||path.join(ROOT,'data');
fs.mkdirSync(DATA,{recursive:true});
function read(name,fallback){const file=path.join(DATA,name);if(!fs.existsSync(file))return fallback;try{return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}catch{throw Error(`Повреждён ${file}. Восстановите файл из .bak перед запуском.`);}}
function write(name,value){const file=path.join(DATA,name);fs.writeFileSync(file+'.tmp',JSON.stringify(value,null,2));if(fs.existsSync(file))fs.copyFileSync(file,file+'.bak');fs.renameSync(file+'.tmp',file);}
let config=read('config.json',{settings:{...DEFAULTS,resetMode:'manual'},bridge:{port:8080,password:''},autoReset:true});
let duckState=read('duck-settings.json',{});
const duckKeys=new Set(['pngtuber_duck_v583_dock_cfg','pngtuber_duck_v583_dock_conn','pngtuber_duck_v581_cfg','pngtuber-duck-feed-total','pngtuber-duck-feed-total-eaten','pngtuber-duck-quote-deck']);
let hub=read('hub.json',[{title:'PNGTuber Duck',url:'http://127.0.0.1:17893/panels/pngtuber-duck/dock.html'},{title:'Таймер стрима',url:'http://127.0.0.1:18390/'}]);
let engine=new Engine(config.settings),state=read('progress.json',null),streamId=state?.streamId||'';
if(state){engine.restore(state.engine);engine.seenMessages=new Map(state.seenMessages||[]);}
let bridge,status='Ожидание запуска',active=null,busyUntil=0,error='';
const clients=new Set();
const MEDIA=path.join(ROOT,'media');fs.mkdirSync(MEDIA,{recursive:true});
function save(){try{write('progress.json',{engine:engine.snapshot(),seenMessages:[...engine.seenMessages],streamId});engine.dirty=false;error='';}catch(e){error=e.message;throw e;}}
function publicConfig(){return {settings:config.settings,bridge:{port:config.bridge.port,passwordSet:!!config.bridge.password},autoReset:config.autoReset};}
function send(client,type,data){client.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);}
function broadcast(type,data){for(const c of clients)send(c,type,data);}
function clear(){active=null;busyUntil=0;broadcast('hide',{});}
function demo(rank,pinned){const s=engine.s,now=Date.now();active={u:{rank,demoRank:rank,pinned,username:s.testName.toLowerCase(),displayName:s.testName,firstSeenAt:now-(rank===1?s.rewardMinutes:s['rank'+rank+'Minutes'])*60000,messageCount:s.testMessages,chatPosition:3},now};busyUntil=pinned?Infinity:now+(s.enterSeconds+s.displaySeconds+s.exitSeconds+s.gapSeconds)*1000;broadcast('show',active);}
function pump(){if(Date.now()<busyUntil||!clients.size||error||engine.s.previewPinned)return;active=null;engine.tick();const u=engine.take();if(u){save();active={u,now:Date.now()};busyUntil=Date.now()+(engine.s.enterSeconds+engine.s.displaySeconds+engine.s.exitSeconds+engine.s.gapSeconds)*1000;broadcast('show',active);}}
function connect(){bridge?.close();bridge=new Bridge(config.bridge,m=>{
 if(m.event.type==='ChatMessage'){const msg=parseChat(m.data);if(msg){engine.message(msg);save();pump();}}
 if(m.event.type==='StreamOnline'&&config.autoReset&&!m.data?.isTest&&!m.data?.isFromSharedChatGuest){const key=m.data?.id||m.data?.startedAt;if(key&&key!==streamId){streamId=key;engine.reset();clear();save();if(engine.s.previewPinned)demo(engine.s.testRank,true);}}
},s=>status=s);}
const port=Number(process.env.PORT||17893);
const server=http.createServer(async(req,res)=>{
 try{
 const host=`127.0.0.1:${port}`;
 if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==`http://${host}`){res.writeHead(403);return res.end();}
 const url=new URL(req.url,`http://${host}`);
 const json=data=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(data));};
 if(req.method==='GET'&&url.pathname==='/api/duck-state')return json(duckState);
 if(req.method==='GET'&&url.pathname==='/api/services'){
   const timer=await new Promise(resolve=>{const c=require('node:net').createConnection({host:'127.0.0.1',port:18390});const done=v=>{c.destroy();resolve(v);};c.setTimeout(800,()=>done(false));c.once('connect',()=>done(true));c.once('error',()=>done(false));});
   const dirs=read('local-panels.json',{'pngtuber-duck':'panels/pngtuber-duck'});
   return json({timer,duck:!!dirs['pngtuber-duck']&&fs.existsSync(path.resolve(ROOT,dirs['pngtuber-duck'],'dock.html'))});
 }
 if(req.method==='GET'&&url.pathname.startsWith('/panels/')){
   const pieces=decodeURIComponent(url.pathname).split('/').filter(Boolean),panel=pieces[1],relative=pieces.slice(2).join('/');
   const directories=read('local-panels.json',{'pngtuber-duck':'panels/pngtuber-duck'});
   if(!Object.hasOwn(directories,panel)||!relative||pieces.includes('..')||relative.includes('\\')){res.writeHead(404);return res.end();}
   const directory=path.resolve(ROOT,directories[panel]);const candidate=path.resolve(directory,relative);
   if(!fs.existsSync(candidate)){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Файлы панели не найдены. Запустите Install.cmd для импорта PNGTuber Duck.');}
   const real=fs.realpathSync(candidate),base=fs.realpathSync(directory);
   if(!real.startsWith(base+path.sep)||!fs.statSync(real).isFile()){res.writeHead(403);return res.end();}
   const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.wav':'audio/wav','.mp3':'audio/mpeg','.woff':'font/woff','.woff2':'font/woff2','.mp4':'video/mp4','.webm':'video/webm'};
   if(!mime[path.extname(real).toLowerCase()]){res.writeHead(403);return res.end();}
   res.setHeader('Content-Type',mime[path.extname(real).toLowerCase()]);fs.createReadStream(real).pipe(res);return;
 }
 if(req.method==='GET'&&url.pathname==='/api/hub')return json(hub);
 if(req.method==='GET'&&url.pathname==='/api/status')return json({app:'rank-cards-local',version:'1.2.0',config:publicConfig(),status,error,users:engine.users.size,session:engine.sessionId,overlayClients:clients.size});
 if(req.method==='GET'&&url.pathname==='/events'){
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});clients.add(res);send(res,'settings',config.settings);
  if(engine.s.previewPinned&&!active)demo(engine.s.testRank,true);else if(active?.u.pinned)send(res,'show',active);
  const keep=setInterval(()=>res.write(': keepalive\n\n'),15000);req.on('close',()=>{clients.delete(res);clearInterval(keep);});return;
 }
 if(req.method==='POST'&&url.pathname.startsWith('/api/')){
  if(!req.headers['content-type']?.startsWith('application/json')){res.writeHead(415);return res.end();}
  let body='';for await(const chunk of req){body+=chunk;if(body.length>100000)throw Error('Слишком большой запрос');}const d=JSON.parse(body||'{}');
  if(url.pathname==='/api/duck-state'){if(!duckKeys.has(d.key)||typeof d.value!=='string'||d.value.length>30000)throw Error('Invalid Duck setting');const next={...duckState,[d.key]:d.value};write('duck-settings.json',next);duckState=next;return json({ok:true});}
  if(url.pathname==='/api/shutdown'){json({ok:true});setTimeout(stop,50);return;}
  if(url.pathname==='/api/hub'){
   if(!Array.isArray(d.panels)||d.panels.length>100)throw Error('Максимум 100 панелей');
   const next=d.panels.map(p=>{const u=new URL(p.url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Нужен HTTP/HTTPS адрес без пароля');return {title:String(p.title||'Панель').slice(0,100),url:u.href};});
   write('hub.json',next);hub=next;return json({ok:true});
  }
  if(url.pathname==='/api/config'){
   const s=settings({...config.settings,...d.settings,testMode:false,instanceRole:'writer'});delete s.exclusions;
   const bp=Number(d.bridge?.port??config.bridge.port);if(!Number.isInteger(bp)||bp<1||bp>65535)throw Error('Порт должен быть 1–65535');
   const next={settings:s,bridge:{port:bp,password:typeof d.bridge?.password==='string'?d.bridge.password:config.bridge.password},autoReset:d.autoReset??config.autoReset};
   write('config.json',next);config=next;engine.s=settings(s);clear();broadcast('settings',s);connect();if(s.previewPinned)demo(s.testRank,true);save();return json({ok:true});
  }
  if(url.pathname==='/api/demo'){const rank=Number(d.rank);if(![1,2,3].includes(rank))throw Error('Неизвестный ранг');clear();demo(rank,!!d.pinned||engine.s.previewPinned);return json({ok:true});}
  if(url.pathname==='/api/hide'){config.settings.previewPinned=false;engine.s.previewPinned=false;write('config.json',config);clear();return json({ok:true});}
  if(url.pathname==='/api/reset'){engine.reset();clear();save();if(engine.s.previewPinned)demo(engine.s.testRank,true);return json({ok:true});}
 }
 if(req.method!=='GET'){res.writeHead(404);return res.end();}
 const names={'/':'index.html','/ranks':'index.html','/hub':'hub.html','/overlay':'overlay.html'};const file=names[url.pathname]||url.pathname.slice(1);
 if(url.pathname.startsWith('/media/')){const name=url.pathname.slice(7);if(!/^[a-zA-Z0-9_-]+\.(mp3|wav|ogg)$/i.test(name)||!fs.existsSync(path.join(MEDIA,name))){res.writeHead(404);return res.end();}res.setHeader('Content-Type',name.endsWith('.wav')?'audio/wav':name.endsWith('.ogg')?'audio/ogg':'audio/mpeg');fs.createReadStream(path.join(MEDIA,name)).pipe(res);return;}
 if(!/^[a-zA-Z0-9.-]+$/.test(file)){res.writeHead(404);return res.end();}
 const full=path.join(ROOT,'public',file);if(!fs.existsSync(full)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json'})[path.extname(full)]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');fs.createReadStream(full).pipe(res);
 }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}
});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Порт занят. Возможно, плашки уже запущены.':e.message);process.exit(1);});
server.listen(port,'127.0.0.1',()=>{console.log(`Настройки: http://127.0.0.1:${port}/\nOBS: http://127.0.0.1:${port}/overlay`);connect();if(process.platform==='win32'&&process.argv.includes('--open-browser'))require('node:child_process').execFile('cmd.exe',['/c','start','','http://127.0.0.1:'+port+'/']);});
const timer=setInterval(()=>{try{pump();if(engine.dirty)save();}catch(e){error=e.message;}},1000);
function stop(){clearInterval(timer);bridge?.close();try{save();}catch(e){console.error(e.message);}for(const c of clients)c.end();server.close(()=>process.exit());}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
