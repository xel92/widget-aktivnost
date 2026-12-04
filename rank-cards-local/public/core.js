/* CHAT_THANKS_API:1 */
/* StreamElements Chat Thanks — автономный ES6+, без внешних зависимостей. */
(function (global) {
  'use strict';
  const VERSION = 2;
  const MINUTE = 60000;
  const DEFAULTS = {
    ranksEnabled:true, rank1Enabled:true, showPosition:true, rank2Enabled:true, rank3Enabled:true, rank2Minutes:120, rank3Minutes:180,
    rank1Name:'Адепт', rank2Name:'Мастер', rank3Name:'Небожитель',
    rank1Text:'Твой путь в нашей обители начался.', rank2Text:'Твоё присутствие придаёт чату силу.', rank3Text:'Твоё имя вписано в легенды нашего чата.', testRank:1,
    rewardMinutes:60, jitterMinutes:5, minMessages:5, recentMinutes:10, checkSeconds:15,
    excludeBots:true, excludedUsers:'', allowRepeat:false, maxUsers:2000, maxQueue:50,
    title:'ЛЕГЕНДА ЧАТА', thankText:'Спасибо, что провёл с нами целый час! 💜',
    primaryColor:'#a879ff', secondaryColor:'#f1cc79', backgroundColor:'#151123', textColor:'#fff7ed',
    statsFont:'Segoe UI', statsFontSize:11, titleFont:'Segoe UI', titleFontSize:12, nameFontSize:38, messageFontSize:22, iconDelaySeconds:.25, fontSize:22, cardWidth:580, cornerRadius:24, position:'bottom-right',
    enterSeconds:.65, displaySeconds:7, exitSeconds:.55, gapSeconds:1,
    particles:true, avatarEnabled:true, showMessages:true, showMinutes:true, soundEnabled:false, soundFile:'', volume:50,
    persistence:true, saveSeconds:15, retentionHours:48, resetMode:'idle', idleHours:6,
    storageNamespace:'ChatThanksV1', instanceRole:'writer', resetToken:'initial',
    previewPinned:false, testMode:false, testRewardSeconds:10, testName:'NightWalker', testMessages:5
  };
  const RANGES = {
    jitterMinutes:[0,60], rank2Minutes:[1,10080], rank3Minutes:[1,10080], testRank:[1,3], rewardMinutes:[1,1440], minMessages:[1,10000], recentMinutes:[1,1440], checkSeconds:[10,30],
    statsFontSize:[8,36], maxUsers:[10,10000], maxQueue:[1,500], titleFontSize:[8,48], nameFontSize:[12,96], messageFontSize:[10,64], fontSize:[12,48], cardWidth:[280,1000], cornerRadius:[0,60],
    enterSeconds:[.1,5], displaySeconds:[1,60], exitSeconds:[.1,5], gapSeconds:[0,30],
    iconDelaySeconds:[0,2], volume:[0,100], saveSeconds:[5,60], retentionHours:[1,720], idleHours:[1,168],
    testRewardSeconds:[1,600], testMessages:[1,10000]
  };
  const BOTS = new Set(['streamelements','streamlabs','nightbot','moobot','fossabot','sery_bot','wizebot','botisimo']);
  const clean = (v, max=100) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max) : '';
  const login = v => clean(v).trim().replace(/^@/,'').toLowerCase();
  const id = () => global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const TITLE_FONTS={
    'Segoe UI':'"Segoe UI",Arial,sans-serif',
    'Arial':'Arial,Helvetica,sans-serif',
    'Georgia':'Georgia,"Times New Roman",serif',
    'Times New Roman':'"Times New Roman",Times,serif',
    'Verdana':'Verdana,Geneva,sans-serif',
    'Courier New':'"Courier New",Courier,monospace'
  };
  function settings(raw={}) {
    const s = {...DEFAULTS};
    for (const k of Object.keys(s)) {
      if (!(k in raw)) continue;
      if (RANGES[k]) {
        const n = Number(raw[k]);
        if (Number.isFinite(n)) s[k] = Math.max(RANGES[k][0], Math.min(RANGES[k][1], n));
      } else if (typeof s[k] === 'boolean') s[k] = raw[k] === true || raw[k] === 'true';
      else s[k] = clean(raw[k], k === 'excludedUsers' ? 10000 : 1000);
    }
    for (const k of ['minMessages','maxUsers','maxQueue','testMessages']) s[k] = Math.floor(s[k]);
    for (const k of ['primaryColor','secondaryColor','backgroundColor','textColor']) {
      if (!/^#[a-f\d]{3}([a-f\d]{3})?$/i.test(s[k])) s[k]=DEFAULTS[k];
    }
    // Старые FIELDS сохраняют прежние пропорции до установки новых контролов.
    if(!Object.prototype.hasOwnProperty.call(raw,'titleFontSize'))s.titleFontSize=s.fontSize*.46;
    if(!Object.prototype.hasOwnProperty.call(raw,'nameFontSize'))s.nameFontSize=s.fontSize*1.7;
    if(!Object.prototype.hasOwnProperty.call(raw,'messageFontSize'))s.messageFontSize=s.fontSize;
    if(!Object.prototype.hasOwnProperty.call(raw,'statsFontSize'))s.statsFontSize=s.fontSize*.49;
    if(!Object.prototype.hasOwnProperty.call(TITLE_FONTS,s.statsFont))s.statsFont=DEFAULTS.statsFont;
    if(!Object.prototype.hasOwnProperty.call(TITLE_FONTS,s.titleFont))s.titleFont=DEFAULTS.titleFont;
    if (!['top-left','top-right','bottom-left','bottom-right','center'].includes(s.position)) s.position=DEFAULTS.position;
    if (!['idle','manual'].includes(s.resetMode)) s.resetMode='idle';
    if (!['writer','observer'].includes(s.instanceRole)) s.instanceRole='observer';
    s.storageNamespace = s.storageNamespace.replace(/[^a-z\d]/gi,'').slice(0,48) || DEFAULTS.storageNamespace;
    s.rank2Minutes=Math.max(s.rewardMinutes+1,s.rank2Minutes);
    s.rank3Minutes=Math.max(s.rank2Minutes+1,s.rank3Minutes);
    s.testRank=Math.round(s.testRank);
    s.exclusions = new Set(s.excludedUsers.split(/[,;\s]+/).map(login).filter(Boolean));
    return s;
  }
  function normalizeEvent(detail) {
    if(!detail||typeof detail!=='object')return null;
    // Принимаем также совместимый вариант с listener внутри события кнопки.
    if(detail.event&&detail.event.listener==='widget-button')return {...detail,listener:'widget-button'};
    return detail;
  }
  function parseMessage(detail) {
    if (!detail || detail.listener !== 'message') return null;
    const d = detail.event && detail.event.data;
    if (!d || typeof d !== 'object') return null;
    const username = login(d.nick);
    const userId = clean(String(d.userId || (d.tags && d.tags['user-id']) || ''));
    if (!username && !userId) return null;
    return {userId, username, displayName:clean(d.displayName || (d.tags && d.tags['display-name']) || username || userId),
      messageId:clean(String(d.msgId || (d.tags && d.tags.id) || ''))};
  }
  function format(template, u, now) {
    const values={displayName:u.displayName,minutes:Math.max(0,Math.floor((now-u.firstSeenAt)/MINUTE)),messages:u.messageCount};
    return template.replace(/\{(displayName|minutes|messages)\}/g, (_, k) => String(values[k]));
  }
  class Engine {
    constructor(raw={}, now=Date.now) {
      this.s=settings(raw); this.now=now; this.users=new Map(); this.queue=[]; this.pending=new Set();
      this.seenMessages=new Map(); this.dirty=false; this.reset();
    }
    reset() {
      const now=this.now(); this.sessionId=id(); this.startedAt=now; this.lastActivityAt=now;
      this.users.clear(); this.queue=[]; this.pending.clear(); this.seenMessages.clear(); this.dirty=true;
    }
    excluded(u) { return this.s.exclusions.has(u.username) || this.s.exclusions.has(login(u.userId)) || (this.s.excludeBots && BOTS.has(u.username)); }
    jitterFactors(u) {
      if(!Array.isArray(u.jitterFactors)||u.jitterFactors.length!==3||!u.jitterFactors.every(v=>finite(v)&&v>=-1&&v<=1)){
        // Session ID supplies entropy. Deterministic migration also survives a reload before the next save.
        const seed=u.sessionId+'|'+this.key(u)+'|'+u.firstSeenAt;
        u.jitterFactors=[1,2,3].map(rank=>{
          let h=2166136261;
          for(const c of seed+'|'+rank){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
          h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;
          return (h>>>0)/4294967295*2-1;
        });this.dirty=true;
      }
      return u.jitterFactors;
    }
    thresholds(u) {
      const base=[this.s.rewardMinutes,this.s.rank2Minutes,this.s.rank3Minutes];
      if(this.s.testMode)return base.map(v=>v*this.s.testRewardSeconds*1000/this.s.rewardMinutes);
      const factors=this.jitterFactors(u);
      // Sorting preserves rank order and the corresponding ± window, even when windows overlap.
      return base.map((v,i)=>Math.max(0,v+factors[i]*this.s.jitterMinutes)*MINUTE).sort((a,b)=>a-b);
    }
    rankAt(u,now=this.now()) {
      const elapsed=now-u.firstSeenAt;
      const thresholds=this.thresholds(u);
      if(this.s.rank3Enabled&&elapsed>=thresholds[2])return 3;
      if(this.s.rank2Enabled&&elapsed>=thresholds[1])return 2;
      return this.s.rank1Enabled&&elapsed>=thresholds[0]?1:0;
    }
    position(u) {
      let place=1;
      for(const other of this.users.values())if(!this.excluded(other)&&other.messageCount>u.messageCount)place++;
      return place;
    }
    checkRewardEligibility(u, now=this.now()) {
      const wait=u?this.thresholds(u)[0]:Infinity;
      return !!u && u.sessionId===this.sessionId && !this.excluded(u) && !this.pending.has(this.key(u)) &&
        now>=u.firstSeenAt && now-u.firstSeenAt>=wait && now-u.lastMessageAt<=this.s.recentMinutes*MINUTE &&
        now>=u.lastMessageAt && u.messageCount>=this.s.minMessages &&
        (this.s.ranksEnabled ? this.rankAt(u,now)>(u.rewardedRank||0) : (!u.rewarded || (this.s.allowRepeat && now-u.rewardedAt>=wait && u.lastMessageAt>u.rewardedAt)));
    }
    key(u) { return u.userId ? `id:${u.userId}` : `login:${u.username}`; }
    maintain(now=this.now()) {
      if (this.s.resetMode==='idle' && now-this.lastActivityAt>=this.s.idleHours*3600000) this.reset();
      for (const [k,u] of this.users) {
        // Награждённые остаются tombstone до конца сессии: очистка не должна разрешать дубль.
        if (!u.rewarded && !this.pending.has(k) && now-u.lastMessageAt>this.s.retentionHours*3600000) {
          this.users.delete(k); this.dirty=true;
        }
      }
    }
    message(m) {
      if (!m) return;
      const now=this.now(); this.maintain(now);
      if (m.messageId) {
        if (this.seenMessages.has(m.messageId)) return;
        this.seenMessages.set(m.messageId,now);
        if (this.seenMessages.size>5000) this.seenMessages.delete(this.seenMessages.keys().next().value);
      }
      let k=this.key(m), u=this.users.get(k);
      if (!u && m.userId && m.username) {
        const fallback=`login:${m.username}`;
        u=this.users.get(fallback);
        if (u) {
          this.users.delete(fallback); u.userId=m.userId; this.users.set(k,u);
          if(this.pending.delete(fallback)){this.pending.add(k);this.queue=this.queue.map(key=>key===fallback?k:key);}
        }
        else u=undefined;
      }
      // Если событие потеряло ID, используем уже известную стабильную запись.
      if (!u && !m.userId && m.username) {
        for (const [key,known] of this.users) if (known.username===m.username) { k=key; u=known; break; }
      }
      if (this.excluded(m)) return;
      this.lastActivityAt=now; this.dirty=true;
      if (!u) {
        if (this.users.size>=this.s.maxUsers) return;
        u={userId:m.userId||'', username:m.username, displayName:m.displayName||m.username,
          firstSeenAt:now,lastMessageAt:now,messageCount:0,rewardedRank:0,rewarded:false,rewardedAt:null,sessionId:this.sessionId};
        this.jitterFactors(u);this.users.set(k,u);
      }
      u.username=m.username || u.username; u.displayName=m.displayName||u.displayName;
      u.lastMessageAt=now; u.messageCount=Math.min(Number.MAX_SAFE_INTEGER,u.messageCount+1);
      this.consider(u,now);
    }
    consider(u,now) {
      if (this.queue.length>=this.s.maxQueue || !this.checkRewardEligibility(u,now)) return false;
      const k=this.key(u); this.queue.push(k); this.pending.add(k); this.dirty=true; return true;
    }
    tick() {
      const now=this.now(); this.maintain(now);
      for (const u of this.users.values()) this.consider(u,now);
    }
    take() {
      while (this.queue.length) {
        const k=this.queue.shift(); this.pending.delete(k); this.dirty=true;
        const u=this.users.get(k), now=this.now();
        // Очередь могла ждать долго: проверяем актуальность ещё раз.
        if (!this.checkRewardEligibility(u,now)) continue;
        const rank=this.s.ranksEnabled?this.rankAt(u,now):0;
        u.rewardedRank=Math.max(u.rewardedRank||0,rank);
        u.rewarded=true; u.rewardedAt=now;
        return {...u,rank,chatPosition:this.position(u)};
      }
      return null;
    }
    snapshot() {
      return {schemaVersion:VERSION,sessionId:this.sessionId,startedAt:this.startedAt,lastActivityAt:this.lastActivityAt,
        resetToken:this.s.resetToken,updatedAt:this.now(),users:Array.from(this.users.values(),u=>({...u})),queue:[...this.queue]};
    }
    restore(data) {
      const now=this.now();
      if (!data || ![1,VERSION].includes(data.schemaVersion) || typeof data.sessionId!=='string' || !data.sessionId ||
        !finite(data.startedAt) || !finite(data.lastActivityAt) || !finite(data.updatedAt) ||
        data.startedAt<0 || data.startedAt>now+MINUTE || data.lastActivityAt<data.startedAt || data.lastActivityAt>now+MINUTE ||
        data.updatedAt>now+MINUTE || !Array.isArray(data.users)) return false;
      if (data.resetToken!==this.s.resetToken || now-data.updatedAt>this.s.retentionHours*3600000 ||
        (this.s.resetMode==='idle' && now-data.lastActivityAt>=this.s.idleHours*3600000)) return false;
      const users=new Map();
      // Не принимаем бесконечные или чрезмерно большие массивы из повреждённого хранилища.
      for (const raw of data.users.slice(0,this.s.maxUsers)) {
        if (!raw || raw.sessionId!==data.sessionId || !finite(raw.firstSeenAt) || !finite(raw.lastMessageAt) ||
          raw.firstSeenAt<data.startedAt || raw.firstSeenAt>raw.lastMessageAt || raw.lastMessageAt>now+MINUTE ||
          !Number.isSafeInteger(raw.messageCount) || raw.messageCount<1 || typeof raw.rewarded!=='boolean' ||
          (raw.rewarded && (!finite(raw.rewardedAt) || raw.rewardedAt<raw.firstSeenAt || raw.rewardedAt>now+MINUTE))) continue;
        const u={userId:clean(raw.userId),username:login(raw.username),displayName:clean(raw.displayName),
          jitterFactors:Array.isArray(raw.jitterFactors)?raw.jitterFactors.slice(0,3):null,
          firstSeenAt:raw.firstSeenAt,lastMessageAt:raw.lastMessageAt,messageCount:raw.messageCount,
          rewardedRank:Number.isInteger(raw.rewardedRank)&&raw.rewardedRank>=0&&raw.rewardedRank<=3?raw.rewardedRank:(raw.rewarded?1:0),
          rewarded:raw.rewarded,rewardedAt:raw.rewarded?raw.rewardedAt:null,sessionId:data.sessionId};
        if (!u.userId && !u.username) continue;
        if (!u.rewarded && now-u.lastMessageAt>this.s.retentionHours*3600000) continue;
        this.jitterFactors(u);users.set(this.key(u),u);
      }
      this.users=users; this.sessionId=data.sessionId; this.startedAt=data.startedAt; this.lastActivityAt=data.lastActivityAt;
      this.queue=[]; this.pending.clear();
      if (Array.isArray(data.queue)) for (const k of data.queue.slice(0,this.s.maxQueue)) {
        if (typeof k==='string' && users.has(k) && !this.pending.has(k)) { this.queue.push(k);this.pending.add(k); }
      }
      this.dirty=false; return true;
    }
  }
  function avatarURL(value){
    try{
      if(typeof value!=='string'||value.length>2048)return null;
      const url=new URL(value.trim());
      if(url.protocol!=='https:'||url.hostname!=='static-cdn.jtvnw.net'||url.port||url.username||url.password||!url.pathname.startsWith('/jtv_user_pictures/'))return null;
      url.hash='';return url.href;
    }catch(_){return null;}
  }
  class AvatarLookup {
    constructor(fetcher=(...args)=>global.fetch(...args),now=Date.now){this.fetcher=fetcher;this.now=now;this.cache=new Map();this.timeoutMs=2500;}
    remember(username,url,ttl){
      this.cache.delete(username);this.cache.set(username,{url,until:this.now()+ttl});
      if(this.cache.size>100)this.cache.delete(this.cache.keys().next().value);
    }
    markFailed(username){this.remember(login(username),null,5*MINUTE);}
    async get(username,signal){
      username=login(username);
      if(!/^[a-z0-9_]{1,25}$/.test(username)||signal?.aborted)return null;
      const cached=this.cache.get(username);
      if(cached&&cached.until>this.now())return cached.url;
      const controller=new AbortController(),abort=()=>controller.abort();
      signal?.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,this.timeoutMs);
      try{
        const response=await this.fetcher('https://decapi.me/twitch/avatar/'+encodeURIComponent(username),{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok)throw new Error('Avatar lookup failed');
        const url=avatarURL(await response.text());
        if(signal?.aborted)return null;
        this.remember(username,url,url?15*MINUTE:5*MINUTE);return url;
      }catch(_){if(!signal?.aborted)this.markFailed(username);return null;}
      finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
    }
  }

  class Renderer {
    constructor(s,doc) {
      this.s=s;this.doc=doc;this.root=doc.getElementById('thanks-root');this.card=doc.getElementById('thanks-card');
      this.timers=new Map();this.audio=null;this.stopped=false;this.avatars=new AvatarLookup();this.avatarGeneration=0;this.stopAvatar=null;
      if (!this.root || !this.card) throw new Error('Нет HTML виджета');
      const vars={primary:s.primaryColor,secondary:s.secondaryColor,panel:s.backgroundColor,ink:s.textColor,
        'stats-font':TITLE_FONTS[s.statsFont],'stats-size':s.statsFontSize+'px','title-font':TITLE_FONTS[s.titleFont],'title-size':s.titleFontSize+'px','name-size':s.nameFontSize+'px','message-size':s.messageFontSize+'px','icon-delay':(s.enterSeconds+Math.min(s.iconDelaySeconds,Math.max(0,s.displaySeconds-.45)))+'s',
        font:s.fontSize+'px',width:s.cardWidth+'px',radius:s.cornerRadius+'px',enter:s.enterSeconds+'s',hold:s.displaySeconds+'s',exit:s.exitSeconds+'s'};
      for(const [k,v] of Object.entries(vars))this.root.style.setProperty('--'+k,v);
      this.root.dataset.position=s.position;
    }
    prepareAvatar(u){
      if(this.stopAvatar)this.stopAvatar();
      const token=++this.avatarGeneration,icon=this.card.querySelector('.thanks-icon');
      const frame=this.card.querySelector('.thanks-avatar-shell'),img=this.card.querySelector('.thanks-avatar-image');
      const placeholder=this.card.querySelector('.thanks-avatar-placeholder'),caption=this.card.querySelector('.thanks-seal-caption');
      if(!icon||!frame||!img)return;
      icon.dataset.avatar='seal';frame.hidden=true;img.hidden=true;if(placeholder)placeholder.hidden=false;
      if(caption)caption.textContent='ПЕЧАТЬ ЧЕСТИ';
      const username=login(u.username);
      if(!this.s.avatarEnabled||!/^[a-z0-9_]{1,25}$/.test(username))return;
      const controller=new AbortController();let timer;
      const inactive=()=>this.stopped||controller.signal.aborted||token!==this.avatarGeneration;
      const cleanup=()=>{clearTimeout(timer);controller.abort();img.onload=null;img.onerror=null;img.removeAttribute('src');};
      this.stopAvatar=cleanup;
      const fallback=()=>{
        if(inactive())return;
        this.avatars.markFailed(username);cleanup();frame.hidden=true;icon.dataset.avatar='fallback';
        if(caption)caption.textContent='ПЕЧАТЬ ЧЕСТИ';
      };
      frame.hidden=false;icon.dataset.avatar='loading';if(caption)caption.textContent='ГЕРОЙ ЧАТА';
      // Общий бюджет загрузки не задерживает очередь или старт анимации.
      timer=setTimeout(fallback,3000);
      this.avatars.get(username,controller.signal).then(url=>{
        if(inactive())return;if(!url){fallback();return;}
        img.onload=()=>{if(inactive())return;clearTimeout(timer);img.hidden=false;if(placeholder)placeholder.hidden=true;icon.dataset.avatar='ready';};
        img.onerror=fallback;img.referrerPolicy='no-referrer';img.decoding='async';img.src=url;
      }).catch(fallback);
    }

    delay(ms) { return new Promise(resolve=>{ const t=setTimeout(()=>{this.timers.delete(t);resolve();},ms);this.timers.set(t,resolve); }); }
    async show(u,now) {
      this.pinned=!!u.pinned;this.previewCancelled=false;
      if(this.stopped)return;
      const d=this.doc,s=this.s;
      const rank=u.demoRank|| (s.ranksEnabled?Math.max(1,Math.min(3,u.rank||1)):0);
      this.root.dataset.rank=String(rank);
      const badge=d.getElementById('thanks-rank');
      if(badge){badge.textContent=rank?s['rank'+rank+'Name']:'';badge.hidden=!rank;}
      const position=d.getElementById('thanks-position');
      if(position){position.textContent=u.chatPosition?'№ '+u.chatPosition+' в чате':'';position.hidden=!s.showPosition||!u.chatPosition;}
      this.prepareAvatar(u);
      // Все имена и шаблоны выводятся textContent, никогда innerHTML.
      d.getElementById('thanks-title').textContent=rank?s['rank'+rank+'Name']:format(s.title,u,now);
      d.getElementById('thanks-name').textContent=u.displayName;
      d.getElementById('thanks-text').textContent=format(rank?s['rank'+rank+'Text']:s.thankText,u,now);
      const mins=d.getElementById('thanks-minutes'), msgs=d.getElementById('thanks-messages');
      mins.textContent=`${Math.max(0,Math.floor((now-u.firstSeenAt)/MINUTE))} мин · с первого сообщения`;
      msgs.textContent=`${u.messageCount} сообщ.`; mins.hidden=!s.showMinutes;msgs.hidden=!s.showMessages;
      this.card.querySelector('.thanks-particles').hidden=!s.particles;
      d.getElementById('chatthanks-diagnostic')?.remove();
      const icon=this.card.querySelector('.thanks-icon');
      if(icon)icon.classList.remove('is-revealing');
      this.card.hidden=false;this.card.className='thanks-card enter';
      // Отдельная анимация эмблемы продолжается при смене enter на hold.
      if(icon){void icon.offsetWidth;icon.classList.add('is-revealing');}
      if (s.soundEnabled && (/^https?:\/\//i.test(s.soundFile) || /^\/media\/[a-zA-Z0-9_-]+\.(mp3|wav|ogg)$/i.test(s.soundFile))) {
        try { this.audio=new global.Audio(s.soundFile);this.audio.volume=s.volume/100;const p=this.audio.play();if(p)p.catch(()=>{}); } catch (_) { /* Звук не блокирует очередь. */ }
      }
      await this.delay(s.enterSeconds*1000);if(this.stopped)return;
      this.card.className='thanks-card hold';
      if(this.pinned&&!this.previewCancelled){
        this.card.querySelector('.thanks-progress').hidden=true;
        await new Promise(resolve=>{this.releasePinned=resolve;});
        this.releasePinned=null;
      }else if(!this.previewCancelled)await this.delay(s.displaySeconds*1000);
      this.card.querySelector('.thanks-progress').hidden=false;if(this.stopped)return;
      this.card.className='thanks-card exit';
      await this.delay(s.exitSeconds*1000);this.card.hidden=true;if(this.stopAvatar){this.stopAvatar();this.stopAvatar=null;}
      if(this.audio){this.audio.pause();this.audio=null;}
    }
    unpin(){
      if(!this.pinned)return;this.previewCancelled=true;this.pinned=false;
      if(this.releasePinned)this.releasePinned();
      for(const [t,resolve] of this.timers){clearTimeout(t);resolve();}this.timers.clear();
    }
    dispose() { this.unpin();this.stopped=true;this.avatarGeneration++;if(this.stopAvatar)this.stopAvatar();for(const [t,resolve] of this.timers){clearTimeout(t);resolve();}this.timers.clear();this.card.hidden=true;if(this.audio)this.audio.pause(); }
  }
  const exported={DEFAULTS,settings,Engine,Renderer,parseMessage,format,normalizeEvent,AvatarLookup,avatarURL};
  if(typeof module!=='undefined' && module.exports)module.exports=exported;
  if(!global.document)return;
  global.ChatThanks=exported;
})(typeof window!=='undefined'?window:globalThis);
