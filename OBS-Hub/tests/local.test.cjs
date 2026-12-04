const {test}=require('node:test'),assert=require('node:assert/strict');
const {Engine}=require('../public/core.js');
const {parseChat,authentication}=require('../bridge.cjs');
test('Modern EventSub chat, legacy chat, shared and synthetic excluded',()=>{
 assert.deepEqual(parseChat({user:{id:'1',login:'xelennum',name:'Xelennum'},messageId:'m'}),{userId:'1',username:'xelennum',displayName:'Xelennum',messageId:'m'});
 assert.equal(parseChat({message:{userId:'1',username:'xelennum',displayName:'X',msgId:'old'}}).messageId,'old');
 for(const field of ['isTest','anonymous','isFromSharedChatGuest'])assert.equal(parseChat({[field]:true,user:{login:'xelennum'}}),null);
 assert.equal(parseChat({meta:{isTest:true},user:{login:'xelennum'}}),null);
});
test('Authentication double SHA256',()=>{const crypto=require('node:crypto'),h=s=>crypto.createHash('sha256').update(s).digest('base64');assert.equal(authentication('pw','salt','challenge'),h(h('pwsalt')+'challenge'));});
test('Portable engine: thresholds, deduplication and restore without repeated rank',()=>{
 let now=1000000;const e=new Engine({rewardMinutes:1,jitterMinutes:0,minMessages:2,resetMode:'manual'},()=>now);
 e.message({username:'a',messageId:'1'});e.message({username:'a',messageId:'1'});assert.equal([...e.users.values()][0].messageCount,1);
 now+=60001;e.message({username:'a',messageId:'2'});assert.equal(e.take().rank,1);
 const restored=new Engine(e.s,()=>now);assert.equal(restored.restore(e.snapshot()),true);restored.tick();assert.equal(restored.take(),null);
});
test('Bridge: Hello authentication, subscription and lifecycle',()=>{
 const {Bridge}=require('../bridge.cjs');const Native=global.WebSocket;const sent=[];let socket;
 global.WebSocket=class{constructor(url){assert.equal(url,'ws://127.0.0.1:8080/');socket=this;}send(v){sent.push(JSON.parse(v));}close(){this.onclose?.();}};
 let bridge;const received=[],statuses=[];
 try{bridge=new Bridge({port:8080,password:'secret'},v=>received.push(v),s=>statuses.push(s));
 socket.onmessage({data:JSON.stringify({request:'Hello',authentication:{salt:'s',challenge:'c'}})});
 assert.equal(sent[0].authentication,authentication('secret','s','c'));
 socket.onmessage({data:JSON.stringify({id:'auth',status:'ok'})});assert.deepEqual(sent[1].events.Twitch,['ChatMessage','StreamOnline']);
 socket.onmessage({data:JSON.stringify({id:'subscribe',status:'ok'})});assert.equal(statuses.at(-1),'Подключено к Streamer.bot');
 socket.onmessage({data:JSON.stringify({event:{source:'Twitch',type:'ChatMessage'},data:{user:{login:'test'}}})});assert.equal(received.length,1);
 }finally{bridge?.close();global.WebSocket=Native;}
});
