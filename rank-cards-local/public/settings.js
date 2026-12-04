document.querySelector('.hub-back').addEventListener('click',e=>{if(window.parent!==window){e.preventDefault();parent.postMessage({type:'obs-hub-back'},location.origin);}});
if(new URLSearchParams(location.search).has('dock'))document.body.classList.add('dock');
let current,fields;
const $=id=>document.getElementById(id);
async function api(url,data){const r=await fetch(url,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});const v=await r.json();if(!r.ok)throw Error(v.error||r.status);return v;}
function notice(e){$('notice').textContent=e.message||e;}
const omitted=new Set(['testMode','testRewardSeconds','persistence','saveSeconds','storageNamespace','instanceRole','resetToken']);
function populate(config){current=config;$('port').value=config.bridge.port;$('auto').checked=config.autoReset;for(const [k,v]of Object.entries(config.settings)){const el=$('f-'+k);if(el){if(el.type==='checkbox')el.checked=v;else el.value=v;}}}
function collect(){const s={...current.settings};for(const k of Object.keys(fields)){const el=$('f-'+k);if(el)s[k]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;}return s;}
async function refresh(){const d=await api('/api/status');$('status').textContent=`${d.status} · Зрителей: ${d.users} · Открытых экранов (включая предпросмотр): ${d.overlayClients}${d.error?' · Ошибка сохранения: '+d.error:''}`;return d;}
(async()=>{
 fields=await(await fetch('/fields.json')).json();const groups=new Map();
 for(const [k,f]of Object.entries(fields)){
  if(omitted.has(k)||['button','hidden'].includes(f.type))continue;
  const group=f.group||'Настройки';if(!groups.has(group)){const box=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=group;box.append(legend);$('fields').append(box);groups.set(group,box);}
  const label=document.createElement('label');label.append(document.createTextNode(f.label||k));const el=document.createElement(f.options?'select':'input');el.id='f-'+k;
  if(f.options){for(const [v,t]of Object.entries(f.options)){const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o);}}
  else{el.type=f.type==='checkbox'?'checkbox':f.type==='number'||f.type==='slider'?'number':f.type==='colorpicker'?'color':'text';for(const p of ['min','max','step'])if(f[p]!=null)el[p]=f[p];}
  label.append(el);groups.get(group).append(label);
 }
 populate((await refresh()).config);
 for(let rank=1;rank<=3;rank++){const b=document.createElement('button');b.textContent='Тест: '+current.settings['rank'+rank+'Name'];b.onclick=()=>api('/api/demo',{rank}).catch(notice);$('tests').append(b);}
 $('form').onsubmit=async e=>{e.preventDefault();try{const bridge={port:Number($('port').value)};if($('password').value)bridge.password=$('password').value;await api('/api/config',{settings:collect(),bridge,autoReset:$('auto').checked});$('password').value='';populate((await refresh()).config);notice('Настройки сохранены.');}catch(e){notice(e);}};
 $('pin').onclick=()=>api('/api/config',{settings:{...collect(),previewPinned:true}}).then(async()=>populate((await refresh()).config)).catch(notice);
 $('hide').onclick=()=>api('/api/hide',{}).then(async()=>populate((await refresh()).config)).catch(notice);
 $('reset').onclick=()=>{if(confirm('Начать новую сессию? Прогресс всех зрителей обнулится.'))api('/api/reset',{}).catch(notice);};
 $('export').onclick=()=>{const blob=new Blob([JSON.stringify({version:1,settings:collect()},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='rank-settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 $('import').onchange=async e=>{try{const d=JSON.parse(await e.target.files[0].text());if(d.version!==1||!d.settings)throw Error('Неизвестный формат');populate({...current,settings:d.settings});notice('Настройки загружены в форму. Нажмите «Сохранить настройки».');}catch(e){notice(e);}};
 setInterval(()=>refresh().catch(()=>notice('Локальный сервер недоступен. Запустите Start.cmd.')),3000);
})().catch(notice);
