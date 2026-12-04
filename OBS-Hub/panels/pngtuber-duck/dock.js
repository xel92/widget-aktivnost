(async () => {
'use strict';
await window.DuckReady;
const BRIDGE_CHANNEL='pngtuber-duck-control-v583'; // compatible bridge for v5.8.3+
const CFG_KEY='pngtuber_duck_v583_dock_cfg';
const CONN_KEY='pngtuber_duck_v583_dock_conn';
const KEYS=['duckVoiceVolume','micName','skin','showHuman','showDuck','humanSleeping','duckSleeping','duckSatietyInterval','openDb','closeDb','rageDb','holdMs','rageHoldMs','shakeEnabled','shakePx','shakeHz','glowEnabled','glowStrength','duckBlinkEnabled','duckFlapEnabled','duckRageEnabled','duckVoiceEnabled','duckShoutLinesEnabled','duckShoutLineSize','duckQuackShakePct','duckQuackFlapHz','duckBobPx','duckBobHz','duckFlapHz','debug'];
const DEFAULT={micName:'auto',skin:'classic',showHuman:true,showDuck:true,humanSleeping:false,duckSleeping:false,duckSatietyInterval:180,openDb:-42,closeDb:-50,rageDb:-18,holdMs:140,rageHoldMs:850,shakeEnabled:true,shakePx:0.5,shakeHz:0.8,glowEnabled:true,glowStrength:60,duckBlinkEnabled:true,duckFlapEnabled:true,duckRageEnabled:true,duckVoiceEnabled:true,duckVoiceVolume:72,duckShoutLinesEnabled:true,duckShoutLineSize:1,duckQuackShakePct:30,duckQuackFlapHz:2,duckBobPx:2,duckBobHz:0.9,duckFlapHz:1.2,debug:false};
const el=id=>document.getElementById(id);
const obsState=el('obs-state'), avatarState=el('avatar-state'), applyStatus=el('apply-status'), error=el('error');
const micToggle=el('mic-toggle'), micList=el('mic-list'), micLabel=el('mic-label'), micMute=el('mic-mute');
const meterFill=el('meter-fill'), meterLine=el('meter-line'), dbRead=el('db-reading');
const connectionDetail=el('connection-detail');
let lastProbeAt=0, connectionStartAt=0, lastAutoQueryAt=0, diagBusy=false;
const preview=el('preview'), ctx=preview.getContext('2d');
const human=new Image(),duck=new Image();
human.src='human.png';duck.src='duck.png';
human.onload=()=>setPreview();duck.onload=()=>setPreview();
let hasSaved=false;
try{hasSaved=!!localStorage.getItem(CFG_KEY)}catch{}
let cfg={...DEFAULT};
try{const {sleeping,...saved}=JSON.parse(localStorage.getItem(CFG_KEY)||'{}');cfg={...cfg,humanSleeping:sleeping===true,duckSleeping:sleeping===true,...saved}}catch{}
const connDefaults={host:'127.0.0.1',port:4455,password:''};
let conn={...connDefaults};
try{conn={...conn,...JSON.parse(localStorage.getItem(CONN_KEY)||'{}')}}catch{}
let ws=null,connected=false,sourceOnline=false,pending=new Map(),seq=0,reconnectTimer=null,sendTimer=null,modelLastSeen=0;
let levels={db:-80,humanFrame:'idle',duckFrame:'idle',speaking:false,raging:false};
let microphoneOptions=['auto'];
let defaultMicName='';
let muteTarget='';
let muteValue=null;
let muteRevision=0;
let muteBusy=false;
const boolKeys=['showHuman','showDuck','shakeEnabled','glowEnabled','duckBlinkEnabled','duckFlapEnabled','duckRageEnabled','duckVoiceEnabled','duckShoutLinesEnabled','debug'];
const sleepKeys=['humanSleeping','duckSleeping'];
const settingKeys=KEYS.filter(key=>key!=='micName' && !sleepKeys.includes(key));
function save(){try{localStorage.setItem(CFG_KEY,JSON.stringify(cfg));hasSaved=true;}catch{}}
function saveConn(){try{localStorage.setItem(CONN_KEY,JSON.stringify(conn));}catch{}}
function flag(node,ok,message){node.classList.toggle('ok',ok===true);node.classList.toggle('warn',ok==='warn');node.querySelector('span:last-child').textContent=message;}
function notice(message,kind='pending'){
  applyStatus.textContent=message;
  applyStatus.style.color=kind==='error'?'#ff9c9c':kind==='ok'?'#8fe0b7':'#a2b7cc';
}
function showError(message=''){error.textContent=message;}
function micName(value){return value==='auto'?'Автовыбор Mic/Aux':value;}
function setMicOpen(open){micList.hidden=!open;micToggle.setAttribute('aria-expanded',String(Boolean(open)));}
function selectedMic(){
  if(cfg.micName === 'auto') return defaultMicName;
  return microphoneOptions.includes(cfg.micName) ? cfg.micName : '';
}
function renderMicMute(){
  micMute.disabled = !connected || !muteTarget || muteValue === null || muteBusy;
  micMute.textContent = muteValue === null ? 'Микрофон' : (muteValue ? 'Микрофон выкл.' : 'Микрофон вкл.');
  micMute.setAttribute('aria-pressed',String(muteValue === false));
  micMute.title = muteTarget ? 'Включить или выключить звук в OBS: '+muteTarget : 'Выбери микрофон OBS';
}
async function syncMicMute(){
  const target=selectedMic();
  const revision=++muteRevision;
  muteTarget=target;muteValue=null;muteBusy=false;renderMicMute();
  if(!connected || !target)return;
  try{
    const {inputMuted}=await request('GetInputMute',{inputName:target});
    if(revision!==muteRevision)return;
    muteValue=Boolean(inputMuted);
    renderMicMute();
  }catch(err){
    if(revision===muteRevision)showError('Микрофон: '+err.message);
  }
}
async function toggleMicMute(){
  const target=muteTarget,revision=muteRevision;
  if(!target || muteValue===null || !connected || muteBusy)return;
  muteBusy=true;renderMicMute();
  try{
    const {inputMuted}=await request('ToggleInputMute',{inputName:target});
    if(revision===muteRevision)muteValue=Boolean(inputMuted);
  }catch(err){
    if(revision===muteRevision)showError('Микрофон: '+err.message);
  }finally{
    if(revision===muteRevision){muteBusy=false;renderMicMute();}
  }
}

function populateMicMenu(){
  const options=[...new Set(['auto',...microphoneOptions])];
  if(cfg.micName && !options.includes(cfg.micName))options.push(cfg.micName);
  micLabel.textContent=micName(cfg.micName);
  const frag=document.createDocumentFragment();
  for(const name of options){
    const b=document.createElement('button');b.type='button';b.className='mic-choice';
    b.dataset.mic=name;b.setAttribute('role','option');b.setAttribute('aria-selected',String(name===cfg.micName));
    b.textContent=micName(name)+(name===cfg.micName?' ✓':'');frag.appendChild(b);
  }
  micList.replaceChildren(frag);
}
function displayValues(){
  el('humanSleeping').setAttribute('aria-pressed',String(cfg.humanSleeping));
  for(const k of KEYS){if(k==='micName' || sleepKeys.includes(k))continue;const field=el(k);if(!field)continue;
    if(boolKeys.includes(k))field.checked=Boolean(cfg[k]);else field.value=cfg[k];
  }
  const fmt=(v,n=1)=>Number(v).toFixed(n).replace('.',',');
  for(const [key,unit] of Object.entries({shakePx:' px',shakeHz:' Гц',glowStrength:'%',duckShoutLineSize:'×',duckVoiceVolume:'%',duckQuackShakePct:'%',duckQuackFlapHz:' Гц',duckBobPx:' px',duckBobHz:' Гц',duckFlapHz:' Гц'})){
    const val=key==='glowStrength'?String(Math.round(Number(cfg[key]))):fmt(cfg[key]);
    el(key+'-output').textContent=val+unit;
  }
  meterLine.style.left=((Math.max(-70,Math.min(0,Number(cfg.rageDb)))+70)/70*100).toFixed(1)+'%';
  populateMicMenu();
}
function validate(){
  const keys=['openDb','closeDb','rageDb'];
  if(keys.some(k=>!Number.isFinite(Number(cfg[k])))){showError('Проверь числовые пороги');return false;}
  if(!(cfg.closeDb < cfg.openDb && cfg.openDb <= cfg.rageDb)){showError('Пороги должны идти по возрастанию: закрыть → открыть → крик');return false;}
  showError();return true;
}
function changeField(k){
  const field=el(k);
  cfg[k]=k==='skin' ? field.value : boolKeys.includes(k) ? field.checked : Number(field.value);
  if(k==='duckSatietyInterval') cfg[k]=Math.max(0,Math.min(3600,Math.round(cfg[k])||0));
  displayValues();
  if(k==='skin' || k==='showHuman' || k==='showDuck'){
    save();
    queueSync();
    setPreview();
    return;
  }
  if(!validate())return;
  save();queueSync();
}
function queueSync(){
  if(sendTimer!==null)clearTimeout(sendTimer);
  if(!connected){notice('Сохранено локально · нет связи с OBS');return;}
  if(!sourceOnline){notice('Сохранено · ожидаю источник модели');return;}
  notice('Применяю…');sendTimer=setTimeout(sendConfig,80);
}
function broadcast(packet){
  if(!ws||ws.readyState!==WebSocket.OPEN||!connected)return false;
  ws.send(JSON.stringify({op:6,d:{requestType:'BroadcastCustomEvent',requestId:'dock-broadcast-'+(++seq),requestData:{eventData:{channel:BRIDGE_CHANNEL,sender:'dock',...packet}}}}));
  return true;
}
function sendConfig(){
  if(!connected||!sourceOnline){queueSync();return;}
  const n=++seq;
  const config = validate() ? {...cfg} : {skin:cfg.skin,showHuman:cfg.showHuman,showDuck:cfg.showDuck,humanSleeping:cfg.humanSleeping,duckSleeping:cfg.duckSleeping};
  broadcast({type:'config',seq:n,config});
  pending.set(n,performance.now());
}
function requestState(){broadcast({type:'request-state'});}
function copyModelState(data){
  if(!data||typeof data!=='object')return;
  for(const key of KEYS)if(Object.prototype.hasOwnProperty.call(data,key))cfg[key]=data[key];
  save();displayValues();setPreview();if(selectedMic()!==muteTarget)syncMicMute();
}
function onCustom(packet){
  if(!packet||packet.channel!==BRIDGE_CHANNEL||packet.sender!=='overlay')return;
  modelLastSeen=performance.now();
  sourceOnline=true;flag(avatarState,true,'Модель: на связи');
  connectionDetail.textContent='Модель отвечает через OBS WebSocket. Настройки могут применяться сразу.';
  if(packet.type==='source-ready'){
    if(hasSaved){sendConfig();}else{copyModelState(packet.config);}requestState();
  }else if(packet.type==='state'){
    if(!hasSaved)copyModelState(packet.config); else sendConfig();
  }else if(packet.type==='status'){
    levels={...levels,...packet};setPreview();
  }else if(packet.type==='applied'){
    if(pending.has(packet.seq)){
      pending.delete(packet.seq);notice('Применено к модели ✓','ok');
    }
  }else if(packet.type==='config-error'){
    notice(packet.message||'Ошибка значений', 'error'); showError(packet.message||'Некорректные параметры');
  }else if(packet.type==='wake-duck-result' && packet.accepted==='true'){
    cfg.duckSleeping=false;
    levels={...levels,duckAutoSleeping:false,duckSleeping:false};
    save();displayValues();setPreview();
  }else if(packet.type==='test-applied'){
    notice('Тест запущен на модели ✓','ok');
  }
}
function setPreview(){
  const p=levels,db=Math.max(-80,Math.min(0,Number(p.db)||-80));
  const pct=(Math.max(-70,db)+70)/70*100;
  meterFill.style.width=pct+'%';
  dbRead.textContent=(db<=-80?'−∞':db.toFixed(1).replace('.',','))+' дБFS';
  const duckSleeping = cfg.duckSleeping || Boolean(p.duckAutoSleeping);
  el('duckSleeping').setAttribute('aria-pressed',String(duckSleeping));
  el('live-state').textContent=(cfg.humanSleeping && duckSleeping)?'Оба спят':cfg.humanSleeping?'Аватар спит':p.duckAutoSleeping?'Утка спит по расписанию':duckSleeping?'Утка спит':p.raging?'Гнев / крик':p.speaking?'Разговор':'Покой';
  ctx.clearRect(0,0,256,256);
  const frames={idle:[0,0],blink:[1,0],talk:[2,0],talkBlink:[0,1],rage:[1,1],rageBlink:[2,1]};
  const draw=(img,key)=>{
    if(!img.complete||!img.naturalWidth)return;
    const [cx,cy]=frames[key]||frames.idle;
    const layer = img === human ? 'human' : 'duck';
    try{
      DuckSkins.draw(ctx,img,cx,cy,cfg.skin,layer,0,0,256,256);
    }catch(error){
      console.warn('Предпросмотр образа недоступен:',error.message);
      DuckSkins.draw(ctx,img,cx,cy,'classic',layer,0,0,256,256);
    }
  };
  if(cfg.showHuman) draw(human,cfg.humanSleeping?'blink':p.humanFrame);
  if(cfg.showDuck) draw(duck,duckSleeping?'blink':p.duckFrame);
}
  function sha256Fallback(bytes){
    const K = new Uint32Array([
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    const h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    const n = bytes.length;
    const total = Math.ceil((n+9)/64)*64;
    const padded = new Uint8Array(total);
    padded.set(bytes); padded[n]=0x80;
    const view=new DataView(padded.buffer), bits=n*8;
    view.setUint32(total-8,Math.floor(bits/4294967296)); view.setUint32(total-4,bits>>>0);
    const w=new Uint32Array(64), rotr=(x,r)=>(x>>>r)|(x<<(32-r));
    for(let pos=0;pos<total;pos+=64){
      for(let i=0;i<16;i++) w[i]=view.getUint32(pos+4*i);
      for(let i=16;i<64;i++){
        const a=w[i-15],b=w[i-2];
        const s0=rotr(a,7)^rotr(a,18)^(a>>>3), s1=rotr(b,17)^rotr(b,19)^(b>>>10);
        w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;
      }
      let [a,b,c,d,e,f,g,j]=h;
      for(let i=0;i<64;i++){
        const s1=rotr(e,6)^rotr(e,11)^rotr(e,25);
        const ch=(e&f)^(~e&g), t1=(j+s1+ch+K[i]+w[i])>>>0;
        const s0=rotr(a,2)^rotr(a,13)^rotr(a,22);
        const maj=(a&b)^(a&c)^(b&c),t2=(s0+maj)>>>0;
        j=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
      }
      h[0]=(h[0]+a)>>>0;h[1]=(h[1]+b)>>>0;h[2]=(h[2]+c)>>>0;h[3]=(h[3]+d)>>>0;
      h[4]=(h[4]+e)>>>0;h[5]=(h[5]+f)>>>0;h[6]=(h[6]+g)>>>0;h[7]=(h[7]+j)>>>0;
    }
    const output=new Uint8Array(32), outView=new DataView(output.buffer);
    for(let i=0;i<8;i++) outView.setUint32(i*4,h[i]);
    return output;
  }
  async function sha256Base64(str){
    const bytes = new TextEncoder().encode(str);
    let digest;
    if(typeof crypto!=='undefined' && crypto.subtle && crypto.subtle.digest){
      try{ digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)); }
      catch(e){ console.warn('Web Crypto недоступен, использую резервный SHA-256.'); }
    }
    if(!digest) digest=sha256Fallback(bytes);
    let raw='';
    for(const byte of digest) raw+=String.fromCharCode(byte);
    return btoa(raw);
  }

function request(requestType,requestData={}){
  if(!connected) return Promise.reject(new Error('OBS не подключён'));
  const rid='dock-'+(++seq);
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{if(pendingReq.has(rid)){pendingReq.delete(rid);reject(new Error('Таймаут '+requestType));}},7000);
    pendingReq.set(rid,{resolve,reject,timeout});
    ws.send(JSON.stringify({op:6,d:{requestType,requestId:rid,requestData}}));
  });
}
const pendingReq=new Map();
const statsInputName = 'Утиная сводка';
const statsVolume = el('stats-volume');
const statsVolumeValue = el('stats-volume-value');

function showStatsVolume(raw){
  const volume = Math.max(0,Math.min(100,Math.round(raw*100)));
  statsVolume.value = volume;
  statsVolumeValue.textContent = volume+'%';
  statsVolume.disabled = false;
}
function sendStatsVolume(value){
  return request('CallVendorRequest',{
    vendorName:'obs-browser',requestType:'emit_event',
    requestData:{event_name:'duck-stats-volume',event_data:{value}}
  });
}
async function syncStatsVolume(){
  const socket = ws;
  statsVolume.disabled = true;
  statsVolumeValue.textContent = '—';
  if(!connected) return;
  try{
    const {inputVolumeMul} = await request('GetInputVolume',{inputName:statsInputName});
    if(socket===ws && connected && Number.isFinite(inputVolumeMul)){
      showStatsVolume(inputVolumeMul);
      await sendStatsVolume(inputVolumeMul);
    }
  }catch{}
}
async function setStatsVolume(){
  try{
    const value = Number(statsVolume.value)/100;
    await request('SetInputVolume',{inputName:statsInputName,inputVolumeMul:value});
    await sendStatsVolume(value);
  }catch(error){
    showError('Громкость сводки: '+error.message);
    syncStatsVolume();
  }
}
statsVolume.addEventListener('input',()=>{statsVolumeValue.textContent=statsVolume.value+'%';});
statsVolume.addEventListener('change',setStatsVolume);

function refreshMics(){
  if(!connected)return;
  Promise.all([request('GetInputList'),request('GetSpecialInputs').catch(()=>({}))]).then(([data,special])=>{
    const names=new Set(['mic1','mic2','mic3','mic4'].map(k=>special[k]).filter(Boolean));
    const kinds=new Set(['wasapi_input_capture','pulse_input_capture','coreaudio_input_capture','jack_input_capture','alsa_input_capture','pipewire_audio_capture','audio_input_capture']);
    for(const input of data.inputs||[]){
      const kind=input.unversionedInputKind||input.inputKind||'';
      if(kinds.has(kind)||kinds.has(kind.replace(/_v\d+$/,'')))names.add(input.inputName);
    }
    microphoneOptions=['auto',...[...names].sort((a,b)=>a.localeCompare(b,'ru'))];
    defaultMicName = ['mic1','mic2','mic3','mic4'].map(key=>special[key]).find(Boolean)
      || (names.size === 1 ? [...names][0] : '');
    populateMicMenu();syncMicMute();
  }).catch(err=>{showError('Список микрофонов: '+err.message);});
}
function connect(){
  if(reconnectTimer){clearTimeout(reconnectTimer);reconnectTimer=null;}
  const host=el('host').value.trim(),port=Number(el('port').value),password=el('password').value;
  if(!host||!Number.isInteger(port)||port<1||port>65535){showError('Проверь адрес и порт OBS');return;}
  conn={host,port,password};saveConn();
  if(ws){ws.onclose=null;ws.onerror=null;ws.onmessage=null;try{ws.close();}catch{}}
  connected=false;sourceOnline=false;syncMicMute();syncStatsVolume();
  flag(obsState,'warn','OBS: подключение…');flag(avatarState,'warn','Модель: ожидаю');
  connectionDetail.textContent='Проверяю соединение с OBS WebSocket…';
  try{ws=new WebSocket(`ws://${host}:${port}`)}catch(err){showError(err.message);return;}
  const sock=ws;
  ws.onmessage=async ev=>{
    if(sock!==ws)return;
    let message;try{message=JSON.parse(ev.data)}catch{return;}
    const d=message.d||{};
    if(message.op===0){
      const identification={rpcVersion:1,eventSubscriptions:1+8};
      if(d.authentication){
        try{const secret=await sha256Base64(password+d.authentication.salt);identification.authentication=await sha256Base64(secret+d.authentication.challenge);}
        catch(err){showError('Ошибка авторизации: '+err.message);return;}
      }
      if(sock===ws&&ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify({op:1,d:identification}));
    }else if(message.op===2){
      connected=true;connectionStartAt=performance.now();flag(obsState,true,'OBS: подключён');showError();
      connectionDetail.textContent='OBS подключён. Жду подтверждение от источника PNGTuber…';
      notice('Подключено · ищу модель');
      refreshMics();syncStatsVolume();requestState();
      // Re-request shortly in case the source's connection has just been established.
      setTimeout(()=>{if(connected && !sourceOnline)requestState();},1300);
    }else if(message.op===5 && d.eventType==='InputVolumeChanged'){
      const info=d.eventData;
      if(info?.inputName===statsInputName && Number.isFinite(info.inputVolumeMul)){
        showStatsVolume(info.inputVolumeMul);
      }
    }else if(message.op===5 && d.eventType==='InputMuteStateChanged'){
      if(d.eventData?.inputName === muteTarget){
        muteValue=Boolean(d.eventData.inputMuted);renderMicMute();
      }
    }else if(message.op===5 && ['InputCreated','InputRemoved','InputNameChanged'].includes(d.eventType)){
      if(d.eventData?.inputName===statsInputName || d.eventData?.oldInputName===statsInputName) syncStatsVolume();
      refreshMics();
    }else if(message.op===5 && d.eventType==='CustomEvent'){
      // Native obs-websocket 5: packet is already d.eventData.
      // Also tolerate a nested wrapper from older test bridges.
      const packet=d.eventData?.channel===BRIDGE_CHANNEL ? d.eventData : d.eventData?.eventData;
      onCustom(packet);
    }else if(message.op===7){
      if(d.requestType==='BroadcastCustomEvent' && !d.requestStatus?.result){
        showError('OBS отклонил событие связи: '+String(d.requestStatus?.comment||d.requestStatus?.code||'ошибка'));
      }
      const r=pendingReq.get(d.requestId);
      if(r){clearTimeout(r.timeout);pendingReq.delete(d.requestId);
        if(d.requestStatus?.result)r.resolve(d.responseData||{});
        else r.reject(new Error(d.requestStatus?.comment||String(d.requestStatus?.code||'unknown')));
      }
    }
  };
  ws.onclose=e=>{
    if(ws!==sock)return;
    connected=false;sourceOnline=false;syncMicMute();syncStatsVolume();
    flag(obsState,false,'OBS: отключён');flag(avatarState,false,'Модель: ожидаю');
    if(e.code===4009){showError('Неверный пароль WebSocket. Открой «Подключение» и проверь его.');el('connection').open=true;}
    else{notice('Соединение закрыто (код '+e.code+')', 'error');reconnectTimer=setTimeout(()=>{if(ws===sock)connect();},4000);}
  };
  ws.onerror=()=>{notice('WebSocket: проблема подключения','error');};
}
async function diagnoseConnection(){
  const now=performance.now();
  if(diagBusy)return;
  diagBusy=true;
  lastProbeAt=now;
  try{
    if(!connected){
      connectionDetail.textContent='Док не подключён к OBS WebSocket. Открой «Подключение к OBS», проверь порт и пароль.';
      return;
    }
    if(sourceOnline){
      connectionDetail.textContent='Связь исправна: источник PNGTuber подтверждает получение событий и отвечает на команды.';
      return;
    }
    connectionDetail.textContent='Запрашиваю все браузерные источники OBS…';
    requestState();
    const {inputs=[]}=await request('GetInputList');
    const browsers=inputs.filter(i=>/browser_source/i.test(String(i.unversionedInputKind||i.inputKind||'')));
    if(!browsers.length){
      connectionDetail.textContent='OBS не обнаружил источников типа «Браузер». Добавь overlay.html в активную сцену.';
      return;
    }

    // v5.8.4 checked only the first 18 sources. OBS can have many more,
    // which produced a false "overlay.html is missing" diagnosis.
    let checked=0, unreadable=0;
    const found=[];
    const errors=[];
    const matchesPath=path=>/(?:^|[\\/])overlay\.html(?:$|[?#])/i.test(path) || /overlay\.html(?:$|[?#])/i.test(path);
    const concurrency=Math.min(8,browsers.length);
    let cursor=0;
    async function worker(){
      while(cursor<browsers.length){
        if(sourceOnline)return;
        const item=browsers[cursor++];
        const name=item.inputName;
        try{
          const data=await request('GetInputSettings',{inputName:name});
          const st=data.inputSettings||{};
          // OBS Browser Source can use a local file or a URL. Read both fields,
          // regardless of whether is_local_file is set.
          const candidates=[st.local_file,st.url,st.file,st.path]
            .filter(v=>typeof v==='string' && v.trim());
          const path=candidates.join(' | ');
          if(candidates.some(matchesPath) || /png.?tuber|duck/i.test(name)){
            found.push({name,path,pathMatch:candidates.some(matchesPath)});
          }
        }catch(err){
          unreadable++;
          errors.push(name+' ('+String(err?.message||err)+')');
        }finally{
          checked++;
          if(!sourceOnline){
            connectionDetail.textContent='Проверено '+checked+' из '+browsers.length+' браузерных источников…';
          }
        }
      }
    }
    await Promise.all(Array.from({length:concurrency},worker));
    if(sourceOnline)return;
    if(!found.length){
      if(unreadable){
        connectionDetail.textContent='Из '+browsers.length+' источников проверено '+checked+', но настройки '+unreadable+
          ' прочитать не удалось. Нельзя подтвердить, что overlay.html отсутствует. '+
          'Проверь локальный файл в свойствах Browser Source. Примеры ошибок: '+errors.slice(0,2).join('; ');
      }else{
        connectionDetail.textContent='Проверены ВСЕ '+browsers.length+' браузерных источников: путь к overlay.html не найден. '+
          'В свойствах источника «Браузер» включи «Локальный файл» и укажи overlay.html из v5.8.7.';
      }
      return;
    }
    const current=found.find(x=>x.pathMatch)||found[0];
    let activeText='';
    try{
      const state=await request('GetSourceActive',{sourceName:current.name});
      if(state.videoActive===false){
        activeText=' Источник НЕ активен: выбери сцену с ним, проверь значок глаза и параметр «Завершать работу, когда источник не виден».';
      }else if(state.videoActive===true){
        activeText=' Источник активен.';
      }
    }catch{}
    const matchText=current.pathMatch?'Путь к overlay.html подтверждён. ':'Источник похож по названию; путь не удалось однозначно подтвердить. ';
    connectionDetail.textContent='Найден браузерный источник «'+current.name+'» (проверено '+checked+' из '+browsers.length+'). '+matchText+
      'Но JavaScript модели пока не подтвердил соединение. Открой «Взаимодействовать» → S, посмотри строку «WebSocket модели» (версия v5.8.7) и при необходимости заново нажми «Подключить / обновить».'+activeText;
    requestState();
  }catch(err){
    connectionDetail.textContent='Проверка источников не удалась: '+String(err?.message||err)+'. OBS подключён, но запрос списка завершился ошибкой.';
  }finally{
    diagBusy=false;
  }
}
function attachUI(){
  el('host').value=conn.host;el('port').value=conn.port;el('password').value=conn.password;
  DuckSkins.populate(el('skin'));
  if(!DuckSkins.valid(cfg.skin)) cfg.skin='classic';
  displayValues();setPreview();
  for(const key of settingKeys){
    const field=el(key);
    field.addEventListener(field.type==='range'?'input':'change',()=>changeField(key));
  }
  for(const key of sleepKeys) el(key).addEventListener('click',()=>{
    if(key === 'duckSleeping' && levels.duckAutoSleeping){
      if(!broadcast({type:'wake-duck'})){
        notice('Связь с OBS нужна, чтобы разбудить утку', 'error');
        return;
      }
      cfg.duckSleeping = false;
      levels = {...levels,duckSleeping:false,duckAutoSleeping:false,duckFrame:'idle'};
    }else{
      cfg[key] = !cfg[key];
    }
    save();
    queueSync();
    displayValues();
    setPreview();
  });
  el('connect').addEventListener('click',connect);
  el('diagnose').addEventListener('click',diagnoseConnection);
  micMute.addEventListener('click',toggleMicMute);
  micToggle.addEventListener('click',()=>setMicOpen(micList.hidden));
  micList.addEventListener('click',ev=>{
    const button=ev.target.closest('[data-mic]');if(!button)return;
    cfg.micName=button.dataset.mic;save();populateMicMenu();setMicOpen(false);syncMicMute();queueSync();
  });
  document.addEventListener('click',ev=>{
    if(!micList.hidden && !ev.target.closest('.mic-picker'))setMicOpen(false);
  });
  micList.addEventListener('keydown',ev=>{if(ev.key==='Escape'){setMicOpen(false);micToggle.focus()}});
  for(const button of document.querySelectorAll('[data-test]')){
    button.addEventListener('click',()=>{
      if(!sourceOnline){notice('Модель не подключена — тест не отправлен','error');return;}
      broadcast({type:'test',name:button.dataset.test,seq:++seq});notice('Запускаю тест…');
    });
  }
  el('reset').addEventListener('click',()=>{
    if(!confirm('Сбросить настройки анимации?'))return;
    cfg={...DEFAULT};save();displayValues();syncMicMute();queueSync();
  });
}
attachUI();
DuckSkins.ready.then(setPreview);
setInterval(()=>{
  if(connected && !sourceOnline && performance.now()-lastAutoQueryAt>2800){
    lastAutoQueryAt=performance.now();requestState();
    if(connectionStartAt && performance.now()-connectionStartAt>6500 && performance.now()-lastProbeAt>12000){
      diagnoseConnection();
    }
  }
  if(connected && sourceOnline && performance.now()-modelLastSeen>4500){sourceOnline=false;flag(avatarState,'warn','Модель: нет ответа');notice('Источник не отвечает · проверь overlay.html');
    connectionDetail.textContent='Модель перестала отвечать. Проверь активность сцены и статус WebSocket в overlay.html.';requestState();}
  for(const [key,at] of pending)if(performance.now()-at>4500){pending.delete(key);notice('Нет подтверждения от модели','error');}
},1100);
if(conn.password || conn.port===4455) connect();
})();
