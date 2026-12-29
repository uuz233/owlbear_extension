import { parse, cue } from "./timing.mjs";
import { peer, gather } from "./rtc.js";
const $ = (id) => document.getElementById(id),
  tab = Number(new URLSearchParams(location.search).get("tab")),
  session = crypto.randomUUID(),
  player = $("player");
const peers = new Map();
let stream,
  ctx,
  node,
  dest,
  lines = [],
  tr = [],
  start = 0,
  position = 0,
  paused = true,
  sync = false,
  live = false,
  prev = "",
  sent = 0,
  track = "",
  nextLoad = 0,
  override = false,
  manual = 0,
  epoch = 0;
function send(kind, data = {}) {
  return chrome.tabs.sendMessage(tab, { kind, session, ...data }).catch(() => {
    $("room").textContent =
      "未连接。请刷新已启用月幕的 Owlbear 房间，再从该标签打开助手。";
  });
}
function connect() {
  $("room").textContent = "等待 DM 房间响应…";
  send("hello");
}
$("retry").onclick = connect;
function count() {
  $("peers").textContent =
    "已直连 " +
    [...peers.values()].filter((x) => x.pc.connectionState === "connected")
      .length +
    " 人 · 等待或失败 " +
    [...peers.values()].filter((x) => x.pc.connectionState !== "connected")
      .length +
    " 人";
}
function drop(id) {
  peers.get(id)?.pc.close();
  peers.delete(id);
  count();
}
async function offer(to) {
  if (!stream || !to) return;
  drop(to);
  const pc = peer(),
    nonce = crypto.randomUUID();
  peers.set(to, { pc, nonce });
  pc.onconnectionstatechange = count;
  for (const t of stream.getAudioTracks()) pc.addTrack(t, stream);
  const desc = await gather(pc, await pc.createOffer());
  if (peers.get(to)?.pc === pc) await send("offer", { to, desc, nonce });
}
chrome.runtime.onMessage.addListener((d, s) => {
  if (s.tab?.id !== tab || d.session !== session) return;
  if (d.kind === "ready") {
    $("room").textContent = "已连接 · " + d.room;
    if (stream) send("start");
  }
  if (d.kind === "clear") hide();
  if (d.kind === "join")
    offer(d.from).catch((e) => ($("audio").textContent = e.message));
  if (d.kind === "leave") drop(d.from);
  const p = peers.get(d.from);
  if (d.kind === "answer" && p && d.nonce === p.nonce)
    p.pc.setRemoteDescription(d.desc).catch(() => drop(d.from));
});
connect();
function stop() {
  const old = stream;
  stream = null;
  for (const id of [...peers.keys()]) drop(id);
  old?.getTracks().forEach((t) => t.stop());
  send("end");
  $("audio").textContent = "未共享音频";
}
$("end").onclick = stop;
$("share").onclick = async () => {
  stop();
  try {
    if ($("mode").value === "app") {
      const capture = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: { suppressLocalAudioPlayback: false },
        systemAudio: "include",
      });
      capture.getVideoTracks().forEach((t) => t.stop());
      if (!capture.getAudioTracks().length)
        throw Error("没有音轨，请重新选择并勾选共享音频");
      stream = new MediaStream(capture.getAudioTracks());
    } else {
      if (!player.src) throw Error("请先选择本地音频");
      if (!ctx) {
        ctx = new AudioContext();
        node = ctx.createMediaElementSource(player);
        node.connect(ctx.destination);
      }
      await ctx.resume();
      if (dest) node.disconnect(dest);
      dest = ctx.createMediaStreamDestination();
      node.connect(dest);
      stream = dest.stream;
    }
    stream.getAudioTracks()[0].onended = stop;
    $("audio").textContent = "正在共享音频 · 玩家请点接收音乐";
    send("start");
  } catch (e) {
    $("audio").textContent = e.message;
  }
};
$("music").onchange = () => {
  if (!$("music").files[0]) return;
  if (player.src) URL.revokeObjectURL(player.src);
  player.src = URL.createObjectURL($("music").files[0]);
  lines = [];
  tr = [];
  override = false;
  $("lrc").value = "";
};
$("loop").onchange = () => (player.loop = $("loop").checked);
$("lrc").onchange = async () => {
  const f = $("lrc").files[0];
  if (f) {
    lines = parse(await f.text());
    tr = [];
    override = true;
    $("song").textContent = "手动字幕 " + lines.length + " 行";
  }
};
const api = async (path) => {
  const r = await fetch("http://127.0.0.1:9863/api/" + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(1800),
    credentials: "omit",
    redirect: "error",
  });
  if (!r.ok) throw Error("本机接口 " + r.status);
  return r.json();
};
async function poll(n) {
  if (n !== epoch || !sync) return;
  try {
    const [q, p] = await Promise.all([api("query"), api("query/progress")]);
    if (n !== epoch) return;
    if (!q.player?.hasSong) throw Error("未识别播放中的歌曲");
    const id = [q.track.title, q.track.author, q.track.duration].join("|");
    if (id !== track) {
      if (track) {
        override = false;
        $("lrc").value = "";
      }
      track = id;
      nextLoad = 0;
      if (!override) {
        lines = [];
        tr = [];
      }
    }
    paused = q.player.isPaused;
    position = Number(p.progress ?? q.player.seekbarCurrentPosition * 1000);
    start = performance.now();
    if (!override && Date.now() > nextLoad) {
      const l = await api("lyric");
      if (n !== epoch || override) return;
      if (l.title && l.title !== q.track.title) throw Error("等待歌词切换");
      lines = parse(l.lrc || "");
      tr = parse(l.translatedLyric || "");
      nextLoad = Date.now() + (lines.length ? 20000 : 2500);
    }
    $("song").textContent =
      q.track.title +
      " · " +
      q.track.author +
      " · " +
      (paused ? "暂停" : Math.floor(position / 1000) + " s") +
      " · " +
      (lines.length ? lines.length + " 行" : "暂无歌词，可导入 LRC");
  } catch (e) {
    if (n === epoch) {
      paused = true;
      $("song").textContent = e.message + " · 请检查 Now Playing 9863 端口";
    }
  } finally {
    if (n === epoch && sync) setTimeout(() => poll(n), 400);
  }
}
$("sync").onclick = () => {
  sync = !sync;
  epoch++;
  $("sync").textContent = sync ? "断开本机歌词" : "连接本机歌词";
  if (sync) poll(epoch);
  else {
    paused = true;
    hide();
    $("song").textContent = "已断开";
  }
};
function hide() {
  live = false;
  manual = 0;
  prev = "";
  send("line", { t: "" });
  $("go").textContent = "向房间显示字幕";
}
$("mode").onchange = () => {
  hide();
  stop();
  sync = false;
  epoch++;
  paused = true;
  player.pause();
  lines = [];
  tr = [];
  track = "";
  override = false;
  $("lrc").value = "";
  $("sync").textContent = "连接本机歌词";
  $("song").textContent = "";
  $("app").hidden = $("mode").value !== "app";
  $("file").hidden = !$("app").hidden;
};
$("go").onclick = () => {
  live = true;
  sent = 0;
  $("go").textContent = "字幕同步中";
};
$("hide").onclick = hide;
$("once").onclick = () => {
  if ($("custom").value.trim()) {
    manual = Date.now() + 5000;
    send("line", { t: $("custom").value.trim() });
    sent = 0;
  }
};
setInterval(() => {
  const file = $("mode").value === "file",
    ms = file
      ? player.currentTime * 1000
      : position + (paused ? 0 : performance.now() - start);
  const t = (file ? player.paused : paused)
    ? ""
    : cue(
        lines,
        $("translation").checked ? tr : [],
        ms + Number($("offset").value),
      );
  $("preview").textContent = t || "…";
  if (manual > Date.now()) return;
  if (manual) {
    manual = 0;
    send("line", { t: "" });
  }
  if (live && (prev !== t || Date.now() - sent > 2600)) {
    prev = t;
    sent = Date.now();
    send("line", { t });
  }
}, 120);
window.addEventListener("pagehide", () => {
  hide();
  stop();
});
