import O, { buildText } from "@owlbear-rodeo/sdk";
import { peer, gather } from "./rtc.js";
const key = "io.uuz233.moon/anchors",
  channel = "io.uuz233.moon/live",
  tag = "月幕 · 字幕";
let bc,
  me,
  gm,
  ready,
  anchors = {},
  version = 0,
  queue = Promise.resolve(),
  last = "",
  expiry,
  pc,
  listen = false,
  status = "尚未连接",
  activeGM,
  session = "",
  room;
const audio = new Audio();
audio.volume = 0.45;
function report(s) {
  status = s;
  bc.postMessage({ status });
}
function send(d) {
  return O.broadcast
    .sendMessage(channel, d, { destination: "REMOTE" })
    .catch(() => report("房间发送失败，请检查连接"));
}
function desk(d) {
  window.postMessage({ moonOut: { ...d, room } }, location.origin);
}
const faces = {
  bold: ["Roboto", 700, .09, 1],
  serif: ["serif", 400, .045, .94],
  light: ["sans-serif", 300, .04, .72],
  mono: ["monospace", 700, .13, 1],
};
let cue = 0, preview = 0, timer;
const live = new Map();
const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("zh",{granularity:"grapheme"}) : null;
function chars(text){
  return segmenter ? Array.from(segmenter.segment(text),p=>p.segment) : Array.from(text);
}
function wrap(text,limit){
  let width=0;
  const lines=[];
  const unit=g=>/^[MW@%]$/.test(g)?1.05:/^[ -~]$/.test(g)?.68:1.06;
  for(const paragraph of text.split(/\r?\n/)){
    let row="", used=0;
    function flush(){
      lines.push(row.trimEnd());
      width=Math.max(width,used);
      row=""; used=0;
    }
    for(const token of paragraph.match(/[a-zA-Z0-9’'-]+|[^a-zA-Z0-9’'-]+/gu)||[]){
      const parts=chars(token);
      if(/^[a-zA-Z0-9]/.test(token)&&used&&used+parts.reduce((a,g)=>a+unit(g),0)>limit)flush();
      for(const g of parts){
        if(used+unit(g)>limit && !/^[，。！？、；：,.!?]$/.test(g))flush();
        if(!used && !g.trim())continue;
        row+=g;used+=unit(g);
      }
    }
    flush();
  }
  return {lines,width};
}
function place(b,c,line,n) {
  const floating = c.mode === "float";
  const [font,weight,stroke,alpha] = faces[c.face] || faces.bold;
  const clamp = (x,m)=>Math.max(m,Math.min(1-m,x));
  const spread = (c.spread || 70)/100;
  const s=b.width*c.size/100;
  let layout=wrap(line,(floating?.45:.9)*b.width/s);
  if(layout.lines.length>3) layout=wrap(line,(floating?.72:.9)*b.width/s);
  const glyphs=chars(layout.lines.join("\n"));
  const w=floating?Math.min(.96*b.width,(layout.width+1)*s):.94*b.width;
  const h=Math.max(floating?0:4,layout.lines.length*1.5+.3)*s;
  const margin=w/b.width/2+.01;
  const left=clamp(c.x/100-spread/2,margin),right=clamp(c.x/100+spread/2,margin);
  const edge=.17*((n*.618034)%1);
  const x=floating?left+(right-left)*(n%2?edge:1-edge):c.x/100;
  const y=clamp(c.y/100,Math.min(.5,h/b.height/2+.01));
  const item = buildText().name(tag).textType("PLAIN").plainText(floating?glyphs[0]:layout.lines.join("\n"))
    .width(w).height(h).padding(0).fontSize(s).fontFamily(font).fontWeight(weight)
    .fillColor(c.color).strokeColor("#090810").strokeWidth(s*stroke)
    .textAlign(floating?"LEFT":"CENTER").textAlignVertical(floating?"TOP":"MIDDLE")
    .position({x:b.min.x+b.width*x-w/2,y:b.min.y+b.height*y-h/2})
    .layer(floating?"PROP":"TEXT").locked(true).disableHit(true)
    .fillOpacity(0).strokeOpacity(0).build();
  return {item,floating,glyphs,duration:Math.min(1900,glyphs.length*78),alpha:alpha*(floating?.86:1)};
}
function enqueue(fn){
  queue=queue.then(fn).catch(e=>report("字幕错误 "+e.message));
}
async function remove(keys){
  if(!keys.length)return;
  await O.scene.local.deleteItems(keys);
  keys.forEach(k=>live.delete(k));
}
async function tick(){
  if(!ready || !live.size)return;
  const now=performance.now(), expired=[], updates=[];
  for(const [id,r] of live){
    if(now>=r.end) expired.push(id);
    else if(!r.done || now>r.end-1800) updates.push(id);
  }
  await remove(expired);
  if(updates.length && ready) await O.scene.local.updateItems(updates,items=>{
    for(const i of items){
      const r=live.get(i.id);
      if(!r)continue;
      const age=now-r.born;
      const t=Math.min(1,age/(r.floating?350:280),(r.end-now)/1800);
      const a=r.alpha*t*t*(3-2*t);
      i.text.style.fillOpacity=i.text.style.strokeOpacity=a;
      if(r.floating){
        const length=r.glyphs.length;
        const count=Math.ceil(length*Math.min(1,age/r.duration,(r.end-now)/1650));
        i.text.plainText=r.glyphs.slice(0,Math.max(1,count)).join("");
      }
      r.done=t===1 && (!r.floating || age>=r.duration);
    }
  });
  schedule();
}
function schedule(){
  if(!timer && [...live.values()].some(r=>!r.done||isFinite(r.end)))
    timer=setTimeout(()=>{timer=null;enqueue(tick)},40);
}
function render(line,config=anchors,trail=false,n=cue){
  const v=++version;
  enqueue(async()=>{
    if(!ready||v!==version)return;
    const old=[];
    for(const [id,r] of live){
      if(trail && r.floating && n-r.cue<2 && n>=r.cue)
        r.end=Math.min(r.end,performance.now()+1800);
      else old.push(id);
    }
    await remove(old);
    if(!line||!ready||v!==version)return;
    const maps=await O.scene.items.getItems(i=>i.type==="IMAGE"&&i.layer==="MAP"&&i.visible&&config[i.id]?.on);
    const records=await Promise.all(maps.map(async m=>place(await O.scene.items.getItemBounds([m.id]),config[m.id],line,n)));
    if(!records.length||v!==version)return;
    await O.scene.local.addItems(records.map(r=>r.item));
    const born=performance.now();
    for(const r of records)live.set(r.item.id,{...r,born,end:r.floating && config!==anchors?born+4500:Infinity,cue:n});
    schedule();
  });
}
function show(t,n,clear=false){
  clearTimeout(expiry);
  if(t!==last || n!==cue){
    last=t;
    cue=n;
    render(t,anchors,!clear);
  }
  if(t)expiry=setTimeout(()=>show("",cue+1),6500);
}
function push(t,force=false){
  const targets=Object.keys(anchors).filter(k=>anchors[k]?.on);
  show(t,cue+Number(force||t!==last),force&&!t);
  send({kind:"line",t,targets,n:cue,clear:force&&!t});
}
function closeAudio() {
  if (pc) pc.close();
  pc = null;
  audio.srcObject = null;
  activeGM = null;
}
async function connect(d, from) {
  closeAudio();
  activeGM = from;
  const p = (pc = peer());
  p.ontrack = (e) => {
    audio.srcObject = new MediaStream([e.track]);
    audio
      .play()
      .then(() => report("已接收音乐"))
      .catch(() => report("浏览器阻止播放，请允许网站声音后重连"));
  };
  p.onconnectionstatechange = () => {
    if (p.connectionState === "failed")
      report("直连失败，请改用语音软件共享音乐");
  };
  await p.setRemoteDescription(d.desc);
  const desc = await gather(p, await p.createAnswer());
  if (p === pc) await send({ kind: "answer", to: from, desc, nonce: d.nonce });
}
async function initialise(ok) {
  ready = ok;
  version++;
  anchors = {};
  live.clear();
  clearTimeout(expiry);
  last = "";
  if (!ok) return;
  const old = await O.scene.local.getItems(
    (i) => i.name === tag && i.disableHit,
  );
  if (old.length) await O.scene.local.deleteItems(old.map((i) => i.id));
  anchors = (await O.scene.getMetadata())[key] || {};
}
O.onReady(async () => {
  me = await O.player.getConnectionId();
  gm = (await O.player.getRole()) === "GM";
  room = O.room.id;
  bc = new BroadcastChannel("moon-" + room + "-" + me);
  O.scene.onReadyChange(initialise);
  await initialise(await O.scene.isReady());
  O.scene.onMetadataChange((m) => {
    if(JSON.stringify(anchors)===JSON.stringify(m[key]||{})) return;
    anchors = m[key] || {};
    render(last);
  });
  let mapSig = "";
  O.scene.items.onChange((items) => {
    const sig = JSON.stringify(
      items
        .filter((i) => i.layer === "MAP")
        .map((i) => [i.id, i.position, i.scale, i.rotation, i.visible]),
    );
    if (sig !== mapSig) {
      mapSig = sig;
      render(last);
    }
  });
  O.broadcast.onMessage(channel, async ({ connectionId: from, data: d }) => {
    if (!d || from === me || (d.to && d.to !== me)) return;
    const player = (await O.party.getPlayers()).find(
      (p) => p.connectionId === from,
    );
    if (!player) return;
    if (
      gm &&
      player.role === "PLAYER" &&
      ["join", "answer", "leave"].includes(d.kind)
    ) {
      desk({ ...d, from });
      return;
    }
    if (player.role !== "GM" || gm) return;
    if (
      d.kind === "line" &&
      typeof d.t === "string" &&
      Array.isArray(d.targets)
    )
      show(d.targets.some((id) => anchors[id]?.on) ? d.t : "", Number.isSafeInteger(d.n)?d.n:cue+Number(d.t!==last),d.clear);
    if (d.kind === "offer" && listen)
      connect(d, from).catch((e) => report(e.message));
    if (d.kind === "end" && from === activeGM) {
      closeAudio();
      report("音乐已停止");
    }
    if (d.kind === "start" && listen) send({ kind: "join" });
  });
  bc.onmessage = ({ data: d }) => {
    if (d.cmd === "status") return report(status);
    if (!gm) {
      if (d.cmd === "volume" || d.cmd === "listen") audio.volume = d.v;
      if (d.cmd === "listen") {
        listen = true;
        report("等候 DM 音频…");
        send({ kind: "join" });
      }
      if (d.cmd === "leave") {
        listen = false;
        closeAudio();
        send({ kind: "leave" });
        report("已关闭音乐");
      }
      return;
    }
    const sample = typeof d.t === "string" ? d.t.trim().slice(0, 240) : "";
    if (d.cmd === "preview" && d.id && sample) {
      render(sample, { [d.id]: { ...d.c, on: true } },false,++preview);
      const v = version;
      setTimeout(() => {
        if (version === v) render(last);
      }, 4600);
    }
    if (d.cmd === "demo" && sample) {
      push(sample,true);
    }
    if (d.cmd === "clear") {
      push("",true);
      desk({ kind: "clear" });
    }
  };
  if (gm)
    window.addEventListener("message", async (e) => {
      const d = e.data?.moonIn;
      if (
        e.source !== window ||
        e.origin !== location.origin ||
        !d ||
        (await O.player.getRole()) !== "GM"
      )
        return;
      if (d.kind === "hello") {
        session = d.session;
        desk({ kind: "ready", session });
        report("桌面助手已连接");
        return;
      }
      if (!session || d.session !== session) return;
      if (d.kind === "line" && ready) push(String(d.t).slice(0, 320));
      if (d.kind === "end" || d.kind === "start") send({ kind: d.kind });
      if (d.kind === "offer")
        send({ kind: "offer", to: d.to, desc: d.desc, nonce: d.nonce });
    });
});
