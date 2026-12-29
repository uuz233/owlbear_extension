(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/timing.mjs
  function parse(s = "") {
    const map = /* @__PURE__ */ new Map(), offset = Number(s.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0);
    for (const row of s.split(/\r?\n/)) {
      const re = /\[(\d+):(\d\d(?:\.\d+)?)\]/g;
      const text = row.replace(re, "").trim();
      for (const [, m, t] of row.matchAll(re)) {
        const at = Math.round((60 * Number(m) + Number(t)) * 1e3) - offset;
        map.set(at, [map.get(at), text].filter(Boolean).join("\n"));
      }
    }
    return [...map].sort((a, b) => a[0] - b[0]);
  }
  function lineAt(lines, time) {
    let lo = 0, hi = lines.length;
    while (lo < hi) {
      const mid = lo + hi >> 1;
      if (lines[mid][0] <= time) lo = mid + 1;
      else hi = mid;
    }
    return lines[lo - 1];
  }
  function cue(lines, tr, time) {
    const a = lineAt(lines, time);
    if (!a?.[1] || time - a[0] > 14e3) return "";
    const b = lineAt(tr, a[0] + 200);
    return a[1] + (b?.[1] && Math.abs(b[0] - a[0]) < 500 && a[1] !== b[1] ? "\n" + b[1] : "");
  }
  var init_timing = __esm({
    "src/timing.mjs"() {
    }
  });

  // src/rtc.js
  function peer() {
    return new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });
  }
  async function gather(pc, desc) {
    await pc.setLocalDescription(desc);
    if (pc.iceGatheringState !== "complete")
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 3500);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(t);
            resolve();
          }
        };
      });
    return pc.localDescription.toJSON();
  }
  var init_rtc = __esm({
    "src/rtc.js"() {
    }
  });

  // src/desk.js
  var require_desk = __commonJS({
    "src/desk.js"() {
      init_timing();
      init_rtc();
      var $ = (id) => document.getElementById(id);
      var tab = Number(new URLSearchParams(location.search).get("tab"));
      var session = crypto.randomUUID();
      var player = $("player");
      var peers = /* @__PURE__ */ new Map();
      var stream;
      var ctx;
      var node;
      var dest;
      var lines = [];
      var tr = [];
      var start = 0;
      var position = 0;
      var paused = true;
      var sync = false;
      var live = false;
      var prev = "";
      var sent = 0;
      var track = "";
      var nextLoad = 0;
      var override = false;
      var manual = 0;
      var epoch = 0;
      function send(kind, data = {}) {
        return chrome.tabs.sendMessage(tab, { kind, session, ...data }).catch(() => {
          $("room").textContent = "\u672A\u8FDE\u63A5\u3002\u8BF7\u5237\u65B0\u5DF2\u542F\u7528\u6708\u5E55\u7684 Owlbear \u623F\u95F4\uFF0C\u518D\u4ECE\u8BE5\u6807\u7B7E\u6253\u5F00\u52A9\u624B\u3002";
        });
      }
      function connect() {
        $("room").textContent = "\u7B49\u5F85 DM \u623F\u95F4\u54CD\u5E94\u2026";
        send("hello");
      }
      $("retry").onclick = connect;
      function count() {
        $("peers").textContent = "\u5DF2\u76F4\u8FDE " + [...peers.values()].filter((x) => x.pc.connectionState === "connected").length + " \u4EBA \xB7 \u7B49\u5F85\u6216\u5931\u8D25 " + [...peers.values()].filter((x) => x.pc.connectionState !== "connected").length + " \u4EBA";
      }
      function drop(id) {
        peers.get(id)?.pc.close();
        peers.delete(id);
        count();
      }
      async function offer(to) {
        if (!stream || !to) return;
        drop(to);
        const pc = peer(), nonce = crypto.randomUUID();
        peers.set(to, { pc, nonce });
        pc.onconnectionstatechange = count;
        for (const t of stream.getAudioTracks()) pc.addTrack(t, stream);
        const desc = await gather(pc, await pc.createOffer());
        if (peers.get(to)?.pc === pc) await send("offer", { to, desc, nonce });
      }
      chrome.runtime.onMessage.addListener((d, s) => {
        if (s.tab?.id !== tab || d.session !== session) return;
        if (d.kind === "ready") {
          $("room").textContent = "\u5DF2\u8FDE\u63A5 \xB7 " + d.room;
          if (stream) send("start");
        }
        if (d.kind === "clear") hide();
        if (d.kind === "join")
          offer(d.from).catch((e) => $("audio").textContent = e.message);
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
        $("audio").textContent = "\u672A\u5171\u4EAB\u97F3\u9891";
      }
      $("end").onclick = stop;
      $("share").onclick = async () => {
        stop();
        try {
          if ($("mode").value === "app") {
            const capture = await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: { suppressLocalAudioPlayback: false },
              systemAudio: "include"
            });
            capture.getVideoTracks().forEach((t) => t.stop());
            if (!capture.getAudioTracks().length)
              throw Error("\u6CA1\u6709\u97F3\u8F68\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u5E76\u52FE\u9009\u5171\u4EAB\u97F3\u9891");
            stream = new MediaStream(capture.getAudioTracks());
          } else {
            if (!player.src) throw Error("\u8BF7\u5148\u9009\u62E9\u672C\u5730\u97F3\u9891");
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
          $("audio").textContent = "\u6B63\u5728\u5171\u4EAB\u97F3\u9891 \xB7 \u73A9\u5BB6\u8BF7\u70B9\u63A5\u6536\u97F3\u4E50";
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
      $("loop").onchange = () => player.loop = $("loop").checked;
      $("lrc").onchange = async () => {
        const f = $("lrc").files[0];
        if (f) {
          lines = parse(await f.text());
          tr = [];
          override = true;
          $("song").textContent = "\u624B\u52A8\u5B57\u5E55 " + lines.length + " \u884C";
        }
      };
      var api = async (path) => {
        const r = await fetch("http://127.0.0.1:9863/api/" + path, {
          cache: "no-store",
          signal: AbortSignal.timeout(1800),
          credentials: "omit",
          redirect: "error"
        });
        if (!r.ok) throw Error("\u672C\u673A\u63A5\u53E3 " + r.status);
        return r.json();
      };
      async function poll(n) {
        if (n !== epoch || !sync) return;
        try {
          const [q, p] = await Promise.all([api("query"), api("query/progress")]);
          if (n !== epoch) return;
          if (!q.player?.hasSong) throw Error("\u672A\u8BC6\u522B\u64AD\u653E\u4E2D\u7684\u6B4C\u66F2");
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
          position = Number(p.progress ?? q.player.seekbarCurrentPosition * 1e3);
          start = performance.now();
          if (!override && Date.now() > nextLoad) {
            const l = await api("lyric");
            if (n !== epoch || override) return;
            if (l.title && l.title !== q.track.title) throw Error("\u7B49\u5F85\u6B4C\u8BCD\u5207\u6362");
            lines = parse(l.lrc || "");
            tr = parse(l.translatedLyric || "");
            nextLoad = Date.now() + (lines.length ? 2e4 : 2500);
          }
          $("song").textContent = q.track.title + " \xB7 " + q.track.author + " \xB7 " + (paused ? "\u6682\u505C" : Math.floor(position / 1e3) + " s") + " \xB7 " + (lines.length ? lines.length + " \u884C" : "\u6682\u65E0\u6B4C\u8BCD\uFF0C\u53EF\u5BFC\u5165 LRC");
        } catch (e) {
          if (n === epoch) {
            paused = true;
            $("song").textContent = e.message + " \xB7 \u8BF7\u68C0\u67E5 Now Playing 9863 \u7AEF\u53E3";
          }
        } finally {
          if (n === epoch && sync) setTimeout(() => poll(n), 400);
        }
      }
      $("sync").onclick = () => {
        sync = !sync;
        epoch++;
        $("sync").textContent = sync ? "\u65AD\u5F00\u672C\u673A\u6B4C\u8BCD" : "\u8FDE\u63A5\u672C\u673A\u6B4C\u8BCD";
        if (sync) poll(epoch);
        else {
          paused = true;
          hide();
          $("song").textContent = "\u5DF2\u65AD\u5F00";
        }
      };
      function hide() {
        live = false;
        manual = 0;
        prev = "";
        send("line", { t: "" });
        $("go").textContent = "\u5411\u623F\u95F4\u663E\u793A\u5B57\u5E55";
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
        $("sync").textContent = "\u8FDE\u63A5\u672C\u673A\u6B4C\u8BCD";
        $("song").textContent = "";
        $("app").hidden = $("mode").value !== "app";
        $("file").hidden = !$("app").hidden;
      };
      $("go").onclick = () => {
        live = true;
        sent = 0;
        $("go").textContent = "\u5B57\u5E55\u540C\u6B65\u4E2D";
      };
      $("hide").onclick = hide;
      $("once").onclick = () => {
        if ($("custom").value.trim()) {
          manual = Date.now() + 5e3;
          send("line", { t: $("custom").value.trim() });
          sent = 0;
        }
      };
      setInterval(() => {
        const file = $("mode").value === "file", ms = file ? player.currentTime * 1e3 : position + (paused ? 0 : performance.now() - start);
        const t = (file ? player.paused : paused) ? "" : cue(
          lines,
          $("translation").checked ? tr : [],
          ms + Number($("offset").value)
        );
        $("preview").textContent = t || "\u2026";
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
    }
  });
  require_desk();
})();
