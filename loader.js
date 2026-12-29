// Stable bootstrap. Keep the room parameters and desktop relay URL intact.
(async () => {
  const { build } = document.currentScript.dataset;
  const notice = document.getElementById("update");
  async function check() {
    try {
      const response = await fetch("manifest.json?check=" + Date.now(), {
        cache: "no-store", signal: AbortSignal.timeout(3500)
      });
      const {version} = await response.json();
      if (/^\d+\.\d+\.\d+$/.test(version) &&
          version.localeCompare(build, "en", {numeric:true}) > 0) return version;
    } catch { /* Start the bundled version even if the check fails. */ }
  }
  const started = performance.now();
  const latest = await check();
  const url = new URL(location.href);
  if (latest && performance.now()-started < 2000 && url.searchParams.get("moonBuild") !== latest) {
    url.searchParams.set("moonBuild", latest);
    location.replace(url.href);
    return;
  }
  if (notice) {
    const notify = v => { if(v) notice.textContent = "月幕 " + v + " 已发布，方便时刷新房间即可更新。"; };
    notify(latest);
    setInterval(async () => notify(await check()), 180000);
  }
})();
