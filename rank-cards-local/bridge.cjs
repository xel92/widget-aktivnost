const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('base64');
const authentication=(password,salt,challenge)=>hash(hash(password+salt)+challenge);
function parseChat(d){
 if(!d||d.isTest||d.meta?.isTest||d.anonymous||d.isFromSharedChatGuest)return null;
 const u=d.user || d.message;
 if(!u)return null;
 const username=String(u.login||u.username||'').toLowerCase();
 if(!/^[a-z0-9_]{1,25}$/.test(username))return null;
 return {username,userId:String(u.id||u.userId||''),displayName:String(u.name||u.displayName||username).slice(0,100),messageId:String(d.messageId||u.msgId||'')};
}
class Bridge{
 constructor(config,onEvent,onStatus){Object.assign(this,{config,onEvent,onStatus});this.connect();}
 connect(){
  if(this.stopped)return;
  this.onStatus('Подключение к Streamer.bot…');
  const ws=this.ws=new WebSocket(`ws://127.0.0.1:${this.config.port}/`);
  const send=o=>ws.send(JSON.stringify(o));
  const subscribe=()=>send({request:'Subscribe',id:'subscribe',events:{Twitch:['ChatMessage','StreamOnline']}});
  const timeout=setTimeout(()=>ws.close(),10000);
  ws.onmessage=e=>{try{const m=JSON.parse(e.data);
   if(m.request==='Hello'){
    if(m.authentication)send({request:'Authenticate',id:'auth',authentication:authentication(this.config.password,m.authentication.salt,m.authentication.challenge)});else subscribe();
   }else if(m.id==='auth'){if(m.status==='ok')subscribe();else{this.onStatus('Неверный пароль Streamer.bot');ws.close();}}
   else if(m.id==='subscribe'){clearTimeout(timeout);if(m.status==='ok')this.onStatus('Подключено к Streamer.bot');else{this.onStatus('Ошибка подписки');ws.close();}}
   else if(m.event?.source==='Twitch')this.onEvent(m);
  }catch{this.onStatus('Не удалось прочитать событие Streamer.bot');}};
  ws.onerror=()=>{};
  ws.onclose=()=>{clearTimeout(timeout);if(!this.stopped){this.onStatus('Нет связи с Streamer.bot — повтор через 5 секунд');this.timer=setTimeout(()=>this.connect(),5000);}};
 }
 close(){this.stopped=true;clearTimeout(this.timer);this.ws?.close();}
}
module.exports={Bridge,parseChat,authentication};
