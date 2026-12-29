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
  ids = [],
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
function render(line, config = anchors) {
  const v = ++version;
  queue = queue
    .then(async () => {
      if (!ready || v !== version) return;
      if (ids.length) {
        if (!line) {
          for (const a of [0.6, 0.25]) {
            if (v !== version) return;
            await O.scene.local.updateItems(ids, (arr) =>
              arr.forEach((i) => {
                i.text.style.fillOpacity = a;
                i.text.style.strokeOpacity = a;
              }),
            );
            await new Promise((r) => setTimeout(r, 50));
          }
        }
        await O.scene.local.deleteItems(ids);
        ids = [];
      }
      if (!line) return;
      const maps = await O.scene.items.getItems(
        (i) =>
          i.type === "IMAGE" &&
          i.layer === "MAP" &&
          i.visible &&
          config[i.id]?.on,
      );
      const items = await Promise.all(
        maps.map(async (m) => {
          const b = await O.scene.items.getItemBounds([m.id]),
            c = config[m.id];
          const s = (b.width * c.size) / 100,
            w = 0.94 * b.width,
            h = s * 4;
          return buildText()
            .name(tag)
            .textType("PLAIN")
            .plainText(line.slice(0, 320))
            .width(w)
            .height(h)
            .fontSize(s)
            .fontWeight(700)
            .fillColor(c.color)
            .strokeColor("#090810")
            .strokeWidth(s * 0.09)
            .textAlign("CENTER")
            .textAlignVertical("MIDDLE")
            .position({
              x: b.min.x + (b.width * c.x) / 100 - w / 2,
              y: b.min.y + (b.height * c.y) / 100 - h / 2,
            })
            .layer("TEXT")
            .locked(true)
            .disableHit(true)
            .fillOpacity(0.1)
            .strokeOpacity(0.1)
            .build();
        }),
      );
      if (!items.length || v !== version) return;
      ids = items.map((i) => i.id);
      await O.scene.local.addItems(items);
      for (const a of [0.32, 0.62, 0.85, 1]) {
        await new Promise((r) => setTimeout(r, 70));
        if (v !== version) return;
        await O.scene.local.updateItems(ids, (arr) =>
          arr.forEach((i) => {
            i.text.style.fillOpacity = a;
            i.text.style.strokeOpacity = a;
          }),
        );
      }
    })
    .catch((e) => {
      ids = [];
      report("字幕错误 " + e.message);
    });
}
function show(t) {
  clearTimeout(expiry);
  if (t !== last) {
    last = t;
    render(t);
  }
  if (t) expiry = setTimeout(() => show(""), 6500);
}
function push(t) {
  const targets = Object.keys(anchors).filter((k) => anchors[k]?.on);
  show(t);
  send({ kind: "line", t, targets });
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
  ids = [];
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
      show(d.targets.some((id) => anchors[id]?.on) ? d.t : "");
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
      render(sample, { [d.id]: { ...d.c, on: true } });
      const v = version;
      setTimeout(() => {
        if (version === v) render(last);
      }, 4000);
    }
    if (d.cmd === "demo" && sample) {
      if (last === sample) render(sample);
      push(sample);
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
