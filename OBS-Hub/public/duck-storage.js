(() => {
 const keys=new Set(['pngtuber_duck_v583_dock_cfg','pngtuber_duck_v583_dock_conn','pngtuber_duck_v581_cfg','pngtuber-duck-feed-total','pngtuber-duck-feed-total-eaten','pngtuber-duck-quote-deck']);
 const native=Storage.prototype.setItem;let chain=Promise.resolve();
 window.DuckStorage={flush:()=>chain};
 window.DuckReady=fetch('/api/duck-state',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Duck storage unavailable');return r.json();}).then(values=>{
  for(const [k,v]of Object.entries(values))if(keys.has(k)&&typeof v==='string')native.call(localStorage,k,v);
  Storage.prototype.setItem=function(k,v){native.call(this,k,v);if(this===localStorage&&keys.has(k)){const payload=JSON.stringify({key:k,value:String(v)});chain=chain.then(async()=>{const r=await fetch('/api/duck-state',{method:'POST',headers:{'Content-Type':'application/json'},body:payload,keepalive:true});if(!r.ok)throw Error('Duck settings could not be saved');}).catch(e=>{console.error(e);window.dispatchEvent(new CustomEvent('duck-storage-error'));});}};
 }).catch(e=>{const box=document.createElement('p');box.textContent='Не удалось загрузить настройки Duck из OBS Hub. Обновите панель после запуска сервера.';box.style.cssText='position:fixed;top:0;background:#311;color:white;padding:12px;z-index:99999';document.body.append(box);throw e;});
})();
