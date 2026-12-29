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
function place(b,c,line,n) {
  const floating = c.mode === "float";
  const [font,weight,stroke,alpha] = faces[c.face] || faces.bold;
  const clamp = (x,m)=>Math.max(m,Math.min(1-m,x));
  const spread = (c.spread || 70)/100;
  const rows = line.split("\n");
  const units = Math.max(...rows.map(r=>Array.from(r).reduce((a,ch)=>a+(ch.charCodeAt(0)<128?.72:1.05),0)));
  const size = b.width*c.size/100;
  const s = floating ? Math.min(size*(.9+.2*((n*.37)%1)),b.width*.9/(units+2),b.height*.65/(rows.length*1.6+1)) : size;
  const w = floating ? Math.min(.94*b.width,(units+2)*s) : .94*b.width;
  const h = floating ? (rows.length*1.6+1)*s : s*4;
  // Low-discrepancy offsets shared by every client, independent of viewport.
  function offset(center,margin,fraction) {
    const low=clamp(center-spread/2,margin), high=clamp(center+spread/2,margin);
    return low+(high-low)*fraction;
  }
  const x = floating ? offset(c.x/100,w/b.width/2+.01,(n*.618034)%1) : c.x/100;
  const y = floating ? offset(c.y/100,h/b.height/2+.04,(n*.414214)%1) : c.y/100;
  const item = buildText().name(tag).textType("PLAIN").plainText(line)
    .width(w).height(h).padding(0).fontSize(s).fontFamily(font).fontWeight(weight)
    .fillColor(c.color).strokeColor("#090810").strokeWidth(s*stroke)
    .textAlign("CENTER").textAlignVertical("MIDDLE")
    .position({x:b.min.x+b.width*x-w/2,y:b.min.y+b.height*y-h/2})
    .layer(floating?"PROP":"TEXT").locked(true).disableHit(true)
    .fillOpacity(0).strokeOpacity(0).build();
  return {item,floating,alpha:alpha*(floating?.86:1),drift:floating?Math.min(s,b.height*.028):0};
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
    else if(r.floating || !r.done) updates.push(id);
  }
  await remove(expired);
  if(updates.length && ready) await O.scene.local.updateItems(updates,items=>{
    for(const i of items){
      const r=live.get(i.id);
      if(!r)continue;
      const age=now-r.born;
      const t=Math.min(1,age/(r.floating?1100:280),(r.end-now)/1800);
      const a=r.alpha*t*t*(3-2*t);
      i.text.style.fillOpacity=i.text.style.strokeOpacity=a;
      i.position.y=r.item.position.y-r.drift*Math.min(1,age/6500);
      r.done=t===1;
    }
  });
  schedule();
}
function schedule(){
  if(!timer && [...live.values()].some(r=>r.floating||!r.done))
    timer=setTimeout(()=>{timer=null;enqueue(tick)},65);
}
function render(line,config=anchors,trail=false,n=cue){
  const v=++version;
  enqueue(async()=>{
    if(!ready||v!==version)return;
    const old=[];
    for(const [id,r] of live){
      if(trail && line && r.floating && n-r.cue<3 && n>r.cue)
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
    for(const r of records)live.set(r.item.id,{...r,born,end:Infinity,cue:n});
    schedule();
  });
}
function show(t,n){
  clearTimeout(expiry);
  if(t!==last || n!==cue || !t){
    last=t;
    cue=n;
    render(t,anchors,true);
  }
  if(t)expiry=setTimeout(()=>show("",cue),6500);
}
function push(t,force=false){
  const targets=Object.keys(anchors).filter(k=>anchors[k]?.on);
  show(t,cue+Number(force||t!==last));
  send({kind:"line",t,targets,n:cue});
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
      show(d.targets.some((id) => anchors[id]?.on) ? d.t : "", Number.isSafeInteger(d.n)?d.n:cue+Number(d.t!==last));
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
      }, 4000);
    }
    if (d.cmd === "demo" && sample) {
      push(sample,true);
    }
    if (d.cmd === "clear") {
      push("");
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
