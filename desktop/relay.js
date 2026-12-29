let session;
chrome.runtime.onMessage.addListener((d, s, reply) => {
  if (
    s.id !== chrome.runtime.id ||
    !s.url?.startsWith(chrome.runtime.getURL("desk.html?"))
  )
    return;
  if (d.kind === "hello") session = d.session;
  if (!session || d.session !== session) return;
  window.postMessage({ moonIn: d }, location.origin);
  reply(true);
});
window.addEventListener("message", (e) => {
  if (
    e.source !== window ||
    e.origin !== location.origin ||
    !session ||
    !e.data?.moonOut
  )
    return;
  chrome.runtime.sendMessage({ ...e.data.moonOut, session }).catch(() => {});
});
