/* Private rooms: the room code makes both the address and the encryption key, so relays only ever see scrambled data. */
{
const {mqtt,nacl,scrypt}=Lib, rooms={}, te=new TextEncoder(), td=new TextDecoder(), KEY=/^(meta|g|r|[sxc][0-5])$/;
let up;const ready=new Promise(r=>up=r);
const join=(c,r)=>{if(r.topic&&c.connected)c.subscribe(r.topic+'/+',{qos:1},e=>{if(!e&&!r.synced)setTimeout(()=>{r.synced=true;r.up();tell(r)},1200)})};
const tell=r=>{clearTimeout(r.t);r.t=setTimeout(()=>r.synced&&r.subs.forEach(f=>f()),30)};
const cs=RELAYS.map(R=>{let c;try{c=mqtt.connect(R.url,{username:R.username,password:R.password,protocolVersion:5,clientId:'tzck'+Math.random().toString(36).slice(2,14),reconnectPeriod:2500,connectTimeout:9000,keepalive:30,resubscribe:false})}catch{return}
 c.on('error',()=>{});
 c.on('connect',()=>{up();Object.values(rooms).forEach(r=>join(c,r))});
 c.on('message',(topic,b,pk)=>{const i=topic.lastIndexOf('/'),k=topic.slice(i+1),r=Object.values(rooms).find(r=>r.topic===topic.slice(0,i));if(!r||!KEY.test(k)||b.length>14000)return;
  if(!b.length){if(r.have[k]){delete r.have[k];tell(r)}return}
  try{const u=new Uint8Array(b),p=nacl.secretbox.open(u.slice(24),u.slice(0,24),r.key);if(!p)return;const m=JSON.parse(td.decode(p));
   /* call set-up notes are passed on once and never kept */
   if(k==='r'){if(pk?.retain||m.k!=='r'||typeof m.i!=='string'||!m.d||r.done.has(m.i))return;r.done.add(m.i);if(r.done.size>400)r.done.delete(r.done.values().next().value);r.sigs.forEach(f=>f(m.d));return}
   if(m.k!==k||!Number.isFinite(m.v)||m.v>Date.now()+864e5||!m.d||typeof m.d!=='object')return;if(!r.have[k]||m.v>r.have[k].v){r.have[k]=m;tell(r)}}catch{}});
 return c}).filter(Boolean);
const open=c=>{let r=rooms[c];if(r){clearTimeout(r.close);return r}
 r=rooms[c]={have:{},subs:new Set(),sigs:new Set(),done:new Set(),synced:false};r.wait=new Promise(y=>r.up=y);
 scrypt(te.encode(c),te.encode('techzooala-colorknock-room-v1'),16384,8,1,48).then(h=>{r.key=h.slice(0,32);r.topic='techzooalack/1/'+[...h.slice(32)].map(x=>x.toString(16).padStart(2,'0')).join('');cs.forEach(m=>join(m,r))});return r};
const shut=c=>{const r=rooms[c];if(!r||r.subs.size)return;clearTimeout(r.close);r.close=setTimeout(()=>{if(r.subs.size)return;cs.forEach(m=>m.connected&&m.unsubscribe(r.topic+'/+'));delete rooms[c]},12000)};
const send=async(c,k,d,life=86400)=>{const r=open(c);await r.wait;let p='';
 if(d){const m=r.have[k]={k,v:Math.max(Date.now(),(r.have[k]?.v||0)+1),d},n=nacl.randomBytes(24),x=nacl.secretbox(te.encode(JSON.stringify(m)),n,r.key);p=new Uint8Array(24+x.length);p.set(n);p.set(x,24);p=Lib.Buf(p)}else delete r.have[k];tell(r);
 /* a room disappears from the relays by itself one day after its last move */
 return Promise.race([Promise.any(cs.map(m=>new Promise((y,n)=>m.publish(r.topic+'/'+k,p,{qos:1,retain:true,properties:d?{messageExpiryInterval:life}:{}},e=>e?n(e):y())))),new Promise((_,n)=>setTimeout(()=>n(new Error('timeout')),9000))])};
const note=async(c,d)=>{const r=open(c);await r.wait;const n=nacl.randomBytes(24),x=nacl.secretbox(te.encode(JSON.stringify({k:'r',i:Math.random().toString(36).slice(2),d})),n,r.key),p=new Uint8Array(24+x.length);p.set(n);p.set(x,24);
 cs.forEach(m=>m.connected&&m.publish(r.topic+'/r',Lib.Buf(p),{qos:1,retain:false}))};
const read=c=>{const h=open(c).have,m=h.meta?.d,g=h.g?.d;if(m?.moved)return{moved:String(m.moved),who:Array.isArray(m.who)?m.who:[]};if(!m||!g)return;const seats={},fx={},chat={};for(let i=0;i<6;i++){seats['s'+i]=h['s'+i]?.d||{k:'',id:'',name:''};fx['s'+i]=h['x'+i]?.d||{};chat['s'+i]=h['c'+i]?.d||{}}return structuredClone({...m,seats,fx,chat,g})};
const snap=(id,d)=>({id,exists:!!d,data:()=>d,metadata:{fromCache:false}});
const put=(c,d,all)=>{const j=[],m={};for(const k of['host','at','open','n'])if(k in d)m[k]=d[k];
 if(all||'open'in d)j.push(send(c,'meta',{...(all?{}:open(c).have.meta?.d),...m}));
 for(const s in d.seats||{})j.push(send(c,s,d.seats[s]));for(const x in d.fx||{})j.push(send(c,'x'+x[1],d.fx[x]));for(const x in d.chat||{})j.push(send(c,'c'+x[1],d.chat[x]));if(d.g)j.push(send(c,'g',d.g));return Promise.all(j)};
const doc=p=>{const c=p.split('/')[1];return{get:async()=>{await open(c).wait;return snap(c,read(c))},set:d=>put(c,d,true),update:d=>put(c,d),
 delete:()=>Promise.all(['meta','g',...[0,1,2,3,4,5].flatMap(i=>['s'+i,'x'+i,'c'+i])].map(k=>send(c,k,null))),acquire:async()=>({acquired:true}),
 /* leaves a note for ten minutes saying where the room went, then empties the old one */
 move:async(to,who)=>{await send(c,'meta',{moved:to,who},600);await Promise.all(['g',...[0,1,2,3,4,5].flatMap(i=>['s'+i,'x'+i,'c'+i])].map(k=>send(c,k,null))).catch(()=>{})},
 signal:d=>note(c,d),onSignal:f=>{const r=open(c);r.sigs.add(f);return()=>r.sigs.delete(f)},
 onSnapshot:f=>{const r=open(c),h=()=>f(snap(c,read(c)));r.subs.add(h);if(r.synced)setTimeout(()=>r.subs.has(h)&&h(),0);return()=>{r.subs.delete(h);shut(c)}}}};
window.claude={use:async n=>n==='db'?(await ready,{doc}):null};
setTimeout(()=>{if(!cs.some(c=>c.connected))document.getElementById('net').textContent='Still connecting. Check your internet, or play on this device.'},12000);
}
