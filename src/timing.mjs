export function parse(s = "") {
  const map = new Map(),
    offset = Number(s.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0);
  for (const row of s.split(/\r?\n/)) {
    const re = /\[(\d+):(\d\d(?:\.\d+)?)\]/g;
    const text = row.replace(re, "").trim();
    for (const [, m, t] of row.matchAll(re)) {
      const at = Math.round((60 * Number(m) + Number(t)) * 1000) - offset;
      map.set(at, [map.get(at), text].filter(Boolean).join("\n"));
    }
  }
  return [...map].sort((a, b) => a[0] - b[0]);
}
export function lineAt(lines, time) {
  let lo = 0,
    hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid][0] <= time) lo = mid + 1;
    else hi = mid;
  }
  return lines[lo - 1];
}
export function cue(lines, tr, time) {
  const a = lineAt(lines, time);
  if (!a?.[1] || time - a[0] > 14000) return "";
  const b = lineAt(tr, a[0] + 200);
  return (
    a[1] +
    (b?.[1] && Math.abs(b[0] - a[0]) < 500 && a[1] !== b[1] ? "\n" + b[1] : "")
  );
}
