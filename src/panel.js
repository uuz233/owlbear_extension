import O from "@owlbear-rodeo/sdk";
const $ = (id) => document.getElementById(id),
  key = "io.uuz233.moon/anchors";
let bc,
  maps = [],
  cfg = {};
function say(t) {
  $("status").textContent = t;
}
function form() {
  return {
    x: +$("x").value,
    y: +$("y").value,
    size: +$("size").value,
    color: $("color").value,
    mode: $("mode").value, face: $("face").value, spread: +$("spread").value,
    on: $("on").checked,
  };
}
function labels() {
  const mode = $("mode").value;
  $("area").hidden = mode === "fixed";
  $("hint").textContent = mode === "echo"
    ? "左右交替，轻微倾斜。中文逐字、英文逐词亮起，整句淡出，最多保留三句。"
    : "左右交替出现，上下固定在指定高度。长句自动换行。";
  for (let id of ["x", "y", "spread"]) $(id + id).textContent = $(id).value + "%";
}
function select() {
  const c = cfg[$("maps").value] || {
    x: 50,
    y: 85,
    size: 2.5,
    color: "#ffdea1",
    on: true,
  };
  for (let k of ["x", "y", "size", "color"]) $(k).value = c[k];
  $("mode").value = c.mode || "fixed";
  $("face").value = c.face || "bold";
  $("spread").value = c.spread || 70;
  $("on").checked = c.on;
  labels();
  $("count").textContent =
    "已启用 " +
    maps.filter((m) => cfg[m.id]?.on).length +
    " / " +
    maps.length +
    " 张地图 · 每张单独保存";
}
async function load() {
  if (!(await O.scene.isReady())) return say("先打开场景");
  const prev = $("maps").value,
    chosen = await O.player.getSelection();
  maps = await O.scene.items.getItems(
    (i) => i.layer === "MAP" && i.type === "IMAGE",
  );
  cfg = (await O.scene.getMetadata())[key] || {};
  $("maps").replaceChildren(
    ...maps.map(
      (m, i) =>
        new Option(i + 1 + " · " + m.name + " · " + m.id.slice(0, 4), m.id),
    ),
  );
  $("maps").value =
    maps.find((m) => chosen?.includes(m.id))?.id ||
    maps.find((m) => m.id === prev)?.id ||
    maps[0]?.id ||
    "";
  select();
  say(maps.length ? "位置按地图宽高百分比计算" : "未找到地图图层中的图片");
}
function bind(id, fn) {
  $(id).onclick = () =>
    Promise.resolve()
      .then(fn)
      .catch((e) => say(e.message));
}
O.onReady(async () => {
  bc = new BroadcastChannel(
    "moon-" + O.room.id + "-" + (await O.player.getConnectionId()),
  );
  const gm = (await O.player.getRole()) === "GM";
  $(gm ? "gm" : "pl").hidden = false;
  bc.onmessage = ({ data: d }) => {
    if (d.status) $(gm ? "bridge" : "status").textContent = d.status;
    if(d.status) $("engine").textContent = d.build ? "字幕引擎 "+d.build : "旧版字幕引擎，请刷新房间";
  };
  bc.postMessage({ cmd: "status" });
  if (!gm) {
    say("等候 DM 播放");
    bind("hear", () =>
      bc.postMessage({ cmd: "listen", v: +$("vol").value / 100 }),
    );
    $("vol").oninput = () =>
      bc.postMessage({ cmd: "volume", v: +$("vol").value / 100 });
    bind("leave", () => bc.postMessage({ cmd: "leave" }));
    return;
  }
  const draft = "moon:sample:" + O.room.id + ":" + O.player.id;
  const sample = $("sample");
  try {
    sample.value = localStorage.getItem(draft) || "";
  } catch {}
  sample.oninput = () => {
    try {
      localStorage.setItem(draft, sample.value);
    } catch {
      say("浏览器禁止本地保存，仍可预览和发送");
    }
  };
  function sendSample(cmd) {
    const id = $("maps").value;
    if (!id) return say("请先选择地图");
    const t = sample.value.trim();
    if (!t) {
      sample.focus();
      return say("请先填写测试字幕");
    }
    bc.postMessage({ cmd, id, c: form(), t });
    say(cmd === "preview" ? "仅在本机预览" : "已发送到启用的地图");
  }
  $("maps").onchange = select;
  $("spread").oninput = labels;
  $("mode").onchange = () => {
    if ($("mode").value === "echo" && $("face").value === "bold" && $("color").value === "#ffdea1") {
      $("face").value = "gold";
      $("color").value = "#e8cf72";
    }
    labels();
  };
  $("face").onchange = () => {
    if ($("face").value === "gold") $("color").value = "#e8cf72";
  };
  $("x").oninput = $("y").oninput = labels;
  bind("refresh", load);
  bind("center", async () => {
    const id = $("maps").value;
    if (!id) return;
    const b = await O.scene.items.getItemBounds([id]),
      p = await O.viewport.inverseTransformPoint({
        x: (await O.viewport.getWidth()) / 2,
        y: (await O.viewport.getHeight()) / 2,
      });
    if (["x", "y"].some((k) => p[k] < b.min[k] || p[k] > b.max[k]))
      return say("视野中心不在所选地图上");
    for (const k of ["x", "y"])
      $(k).value = (100 * (p[k] - b.min[k])) / (b.max[k] - b.min[k]);
    labels();
    if (sample.value.trim()) sendSample("preview");
    else say("位置已更新，填写测试字幕后可预览");
  });
  bind("save", async () => {
    const id = $("maps").value;
    if (!maps.some((m) => m.id === id)) return;
    const latest = (await O.scene.getMetadata())[key] || {};
    cfg = { ...latest, [id]: form() };
    await O.scene.setMetadata({ [key]: cfg });
    select();
    say("已保存 · " + $("maps").selectedOptions[0].text);
  });
  for (const [id, cmd] of [
    ["test", "preview"],
    ["demo", "demo"],
    ["clear", "clear"],
  ])
    bind(id, () => {
      if (cmd === "demo" && !maps.some((m) => cfg[m.id]?.on))
        return say("请先保存一个启用的位置");
      if (cmd === "clear") return bc.postMessage({ cmd });
      sendSample(cmd);
    });
  O.scene.onReadyChange((ok) => {
    if (ok) load();
    else {
      $("maps").replaceChildren();
      maps = [];
      say("等待场景");
    }
  });
  await load();
});
