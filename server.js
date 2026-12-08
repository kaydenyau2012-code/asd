// Backrooms multiplayer server: serves index.html and relays game messages over WebSocket (/ws).
// No dependencies. Run:  node server.js   (PORT env var optional, default 3000)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=+process.env.PORT||3000,ADMIN_PW=process.env.ADMIN_PASSWORD||'',MAXP=10;
const INDEX=path.join(__dirname,'index.html');
const server=http.createServer((req,res)=>{
 const u=req.url.split('?')[0];
 if(u==='/healthz'){res.writeHead(200,{'Content-Type':'application/json'});return res.end('{"ok":true}')}
 if(u==='/'||u==='/index.html'){fs.readFile(INDEX,(e,d)=>{if(e){res.writeHead(500);return res.end('index.html missing')}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});res.end(d)});return}
 res.writeHead(404);res.end('Not found')});
/* ---- minimal RFC 6455 websocket ---- */
function frame(op,buf){const n=buf.length;let h;if(n<126)h=Buffer.from([0x80|op,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=0x80|op;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=0x80|op;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}return Buffer.concat([h,buf])}
class Sock{constructor(s){this.s=s;this.buf=Buffer.alloc(0);this.frag=null;this.alive=true;this.room=null;this.id=-1;this.n='';this.c='';this.on=()=>{};this.onclose=()=>{}
 s.on('data',d=>{this.buf=Buffer.concat([this.buf,d]);if(this.buf.length>65536*4){this.close();return}this.parse()});
 s.on('close',()=>this.end());s.on('error',()=>this.end())}
 end(){if(!this.alive)return;this.alive=false;this.onclose()}
 close(){try{this.s.write(frame(8,Buffer.alloc(0)))}catch(e){}try{this.s.destroy()}catch(e){}this.end()}
 send(o){if(!this.alive)return;try{this.s.write(frame(1,Buffer.from(typeof o==='string'?o:JSON.stringify(o))))}catch(e){}}
 parse(){for(;;){const b=this.buf;if(b.length<2)return;const op=b[0]&15,fin=b[0]&128,mk=b[1]&128;let n=b[1]&127,o=2;
  if(n===126){if(b.length<4)return;n=b.readUInt16BE(2);o=4}else if(n===127){if(b.length<10)return;n=Number(b.readBigUInt64BE(2));o=10}
  if(!mk){this.close();return}if(n>100000){this.close();return}if(b.length<o+4+n)return;
  const key=b.slice(o,o+4),p=Buffer.from(b.slice(o+4,o+4+n));for(let i=0;i<n;i++)p[i]^=key[i&3];this.buf=b.slice(o+4+n);
  if(op===8){this.close();return}if(op===9){try{this.s.write(frame(10,p))}catch(e){}continue}if(op===10)continue;
  if(op===1||op===2||op===0){if(op!==0)this.frag=[];if(!this.frag)this.frag=[];this.frag.push(p);if(fin){const m=Buffer.concat(this.frag).toString();this.frag=null;this.on(m)}}}}}
server.on('upgrade',(req,s)=>{
 if((req.url||'').split('?')[0]!=='/ws'||!req.headers['sec-websocket-key']){s.destroy();return}
 const acc=crypto.createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+acc+'\r\n\r\n');
 s.setNoDelay(true);const ws=new Sock(s);ws.on=m=>onMsg(ws,m);ws.onclose=()=>leave(ws);ws.hb=Date.now()});
/* ---- rooms ---- */
const rooms=new Map();
const clean=(v,n)=>String(v==null?'':v).replace(/[^\w #\-.!?]/g,'').slice(0,n);
const roster=r=>{const list=[...r.p.values()].map(p=>({id:p.id,n:p.n,c:p.c}));r.p.forEach(p=>p.send({t:'roster',list}))};
const others=(r,ws,o)=>{const s=JSON.stringify(o);r.p.forEach(p=>{if(p!==ws)p.send(s)})};
function leave(ws){const r=ws.room;if(!r)return;ws.room=null;r.p.delete(ws.id);
 if(ws.id===0){r.p.forEach(p=>{p.send({t:'closed'});p.room=null});rooms.delete(r.code)}else{if(r.p.size)roster(r);else rooms.delete(r.code)}}
function onMsg(ws,raw){if(typeof raw!=='string'||raw.length>4000)return;let m;try{m=JSON.parse(raw)}catch(e){return}if(!m||typeof m.t!=='string')return;
 if(!ws.room){
  if(m.t==='host'){let code;for(let i=0;i<50;i++){code=String(1000+Math.floor(Math.random()*9000));if(!rooms.has(code))break}if(rooms.has(code))return ws.send({t:'err',m:'Server is full, try again.'});
   const r={code,p:new Map()};rooms.set(code,r);ws.room=r;ws.id=0;ws.n=clean(m.n,16)||'Player';ws.c=clean(m.c,12);r.p.set(0,ws);ws.send({t:'hosted',code,id:0});roster(r);return}
  if(m.t==='join'){const r=rooms.get(String(m.code||'').trim());if(!r)return ws.send({t:'err',m:'No room with that code.'});
   if(r.p.size>=MAXP)return ws.send({t:'err',m:'That room is full.'});if(r.started)return ws.send({t:'err',m:'That game has already started.'});
   let id=1;while(r.p.has(id))id++;ws.room=r;ws.id=id;ws.n=clean(m.n,16)||'Player';ws.c=clean(m.c,12);r.p.set(id,ws);ws.send({t:'joined',code:r.code,id});roster(r);return}
  return}
 const r=ws.room;
 switch(m.t){
  case 'start':if(ws.id!==0)return;r.started=true;others(r,ws,{t:'start',seed:m.seed,cfg:m.cfg,mode:m.mode});break;
  case 'p':case 'shot':case 'ev':case 'ms':case 'chat':{m.id=ws.id;others(r,ws,m);break}
  case 'mh':{m.id=ws.id;const t=r.p.get(+m.to|0);if(t)t.send(m);break}
  case 'agive':case 'admin':{if(!ADMIN_PW||m.pw!==ADMIN_PW)return;delete m.pw;m.from=ws.n;const t=r.p.get(+m.to|0);if(t)t.send(m);break}
 }}
setInterval(()=>{rooms.forEach(r=>r.p.forEach(p=>{try{p.s.write(frame(9,Buffer.alloc(0)))}catch(e){}}))},25000);
server.listen(PORT,()=>console.log('Backrooms server running: http://localhost:'+PORT));
