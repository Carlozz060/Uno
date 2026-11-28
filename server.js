const http=require('http'),fs=require('fs'),path=require('path');
const srv=http.createServer((q,r)=>fs.readFile(path.join(__dirname,'index.html'),(e,d)=>{r.writeHead(e?404:200,{'Content-Type':'text/html; charset=utf-8'});r.end(e?'index.html nao encontrado':d)}));
const io=require('socket.io')(srv,{cors:{origin:'*'}});
const rooms={},EM=['😀','😡','😎','👍'];
const clean=s=>String(s||'').replace(/[<>&"'`]/g,'').trim().slice(0,12);
const info=r=>({code:r.code,host:r.pl[0].id,opts:r.opts,pub:r.pub,ig:r.ig,players:r.pl.map(p=>({sid:p.id,name:p.name,muted:p.muted}))});
const push=r=>io.to(r.code).emit('room',info(r));
io.on('connection',s=>{
  const uid=String(s.handshake.auth.uid||'').slice(0,40),ip=String(s.handshake.headers['x-forwarded-for']||s.handshake.address).split(',')[0].trim();
  const R=()=>rooms[s.room],me=()=>R()&&R().pl.find(p=>p.id==s.id),isH=()=>R()&&R().pl[0].id==s.id;
  function out(){const r=R();if(!r)return;s.leave(r.code);s.room=null;
    if(r.pl[0].id==s.id){io.to(r.code).emit('closed');io.in(r.code).socketsLeave(r.code);delete rooms[r.code];return}
    r.pl=r.pl.filter(p=>p.id!=s.id);io.to(r.pl[0].id).emit('left',s.id);push(r)}
  function enter(r,name){let n=name||'Jogador',k=1;const b=n;while(r.pl.some(p=>p.name==n))n=b+(++k);
    r.pl.push({id:s.id,name:n,muted:false,uid,ip});s.join(r.code);s.room=r.code;push(r)}
  s.on('create',d=>{out();let c;do c=Math.random().toString(36).slice(2,6).toUpperCase();while(rooms[c]);const o=d.opts||{};
    rooms[c]={code:c,pub:!!d.pub,ig:false,ban:new Set(),opts:{chat:!!o.chat,swap:!!o.swap,stack:!!o.stack},pl:[]};enter(rooms[c],clean(d.name))});
  s.on('join',(d,cb)=>{const r=rooms[String(d.code||'').toUpperCase().trim()];
    if(!r)return cb({err:'Sala não encontrada.'});
    if(r.ban.has(uid)||r.ban.has(ip))return cb({err:'Você foi banido desta sala.'});
    if(r.ig)return cb({err:'A partida está em andamento. Entre entre as rodadas.'});
    if(r.pl.length>=8)return cb({err:'Sala cheia.'});
    if(s.room!=r.code){out();enter(r,clean(d.name))}cb({ok:1})});
  s.on('list',cb=>cb(Object.values(rooms).filter(r=>r.pub&&!r.ig&&r.pl.length<8).map(r=>({code:r.code,host:r.pl[0].name,n:r.pl.length}))));
  s.on('ig',v=>{if(isH()){R().ig=!!v;push(R())}});
  s.on('act',a=>{const r=R();if(r&&!isH())io.to(r.pl[0].id).emit('act',{from:s.id,a})});
  s.on('sync',m=>{const r=R();if(!r||!isH())return;for(const p of r.pl)if(m[p.id])io.to(p.id).emit('view',m[p.id])});
  s.on('chat',t=>{const r=R(),p=me();if(r&&p&&r.opts.chat&&!p.muted)io.to(r.code).emit('chat',{n:p.name,t:String(t).slice(0,80)})});
  s.on('emo',e=>{const r=R(),p=me();if(r&&p&&!p.muted&&EM.includes(e))io.to(r.code).emit('emo',{from:s.id,e})});
  const adm=(t,id)=>{const r=R();if(!r||!isH()||id==s.id)return;const p=r.pl.find(x=>x.id==id);if(!p)return;
    if(t=='mute'){p.muted=!p.muted;return push(r)}
    if(t=='ban'){r.ban.add(p.uid);r.ban.add(p.ip)}
    const t2=io.sockets.sockets.get(id);if(t2){t2.emit('kicked',t=='ban'?'Você foi banido da sala.':'Você foi expulso da sala.');t2.leave(r.code);t2.room=null}
    r.pl=r.pl.filter(x=>x.id!=id);io.to(r.pl[0].id).emit('left',id);push(r)};
  ['mute','kick','ban'].forEach(t=>s.on(t,id=>adm(t,id)));
  s.on('leave',out);s.on('disconnect',out);
});
srv.listen(process.env.PORT||3000,()=>console.log('UNO rodando'));
