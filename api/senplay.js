// v64 — Vercel function: /senplay/* → https://senplay.web.id/api/*
// Penyedia tambahan: Donghive, AnimeXin (donghua) + Otakudesu, Animasu, Winbu (anime). Server mereka sudah mengurai (resolve) pautan hos video luar
// menjadi fail langsung (.m3u8 / .mp4) lewat /episode/:slug/stream — DongRun memakainya sebagai "Server 1" di pemain ArtPlayer.
// Sama seperti api/sanka.js: header pelayar penuh, ulang dengan profil lain, tolak balasan "banned / challenge", cache CDN.
const ORIGIN = "https://senplay.web.id/api";
const SITE = "https://senplay.web.id";
const PROFILES = [
  { "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
    Accept: "application/json, text/plain, */*", "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7", Referer: SITE + "/donghua" },
  { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    Accept: "application/json", "Accept-Language": "en-US,en;q=0.9", Referer: SITE + "/" },
];
const BLOCKED = /banned|suspicious activity|just a moment|cf-chl|attention required|access denied|captcha/i;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Allow-Headers": "*" };
// /stream mengurai hos luar → lambat & berubah-ubah: cache pendek. Detail/senarai lebih lama.
const ttl = (p) => (/\/episode\/[^/]+\/stream$/.test(p) ? 60 : /\/episode\//.test(p) ? 120 : /schedule/.test(p) ? 900 : /\/manga\/[^/]+$|\/anime\/[^/]+$/.test(p) ? 300 : 120);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const looksJson = (t) => { const s = String(t).trimStart(); return s.startsWith("{") || s.startsWith("["); };

async function fetchUpstream(target) {
  let last = { status: 502, msg: "upstream tidak terjangkau" };
  const deadline = Date.now() + 25000; // /stream boleh lambat (resolver mengurai hos luar)
  for (let i = 0; i < PROFILES.length && deadline - Date.now() > 1500; i++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), Math.min(14000, deadline - Date.now()));
    try {
      const r = await fetch(target, { headers: PROFILES[i], redirect: "follow", signal: ac.signal });
      const body = await r.text();
      clearTimeout(timer);
      if (BLOCKED.test(body.slice(0, 2000)) && !looksJson(body)) { last = { status: 503, msg: "sumber menyekat IP proxy sementara" }; await sleep(250); continue; }
      if (r.status === 404 && looksJson(body)) return { status: 404, body, type: "application/json" };
      if (r.ok && looksJson(body)) return { status: 200, body, type: "application/json; charset=utf-8" };
      last = { status: r.status >= 400 ? r.status : 502, msg: "upstream " + r.status + (r.ok ? " bukan JSON" : "") };
      if (r.status === 429) await sleep(500 * (i + 1));
    } catch (e) { clearTimeout(timer); last = { status: 502, msg: "upstream tidak terjangkau: " + String((e && e.message) || e) }; }
  }
  return { status: [403, 429, 503].includes(last.status) ? 503 : 502, body: JSON.stringify({ success: false, status: "error", message: last.msg }), type: "application/json", fail: true };
}

module.exports = async (req, res) => {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "GET" && req.method !== "HEAD") { res.status(405).end("method not allowed"); return; }
  const q = { ...(req.query || {}) };
  const segs = [].concat(q.__p || []).join("/").split("/").filter(Boolean);
  delete q.__p; delete q.path;
  if (segs.some((s) => s === ".." || s === ".")) { res.status(400).end("bad path"); return; }
  // hanya dua penyedia yang diizinkan (jangan jadi proksi terbuka ke seluruh API senplay)
  if (!/^(donghive|animexin|otakudesu|animasu|winbu)$/.test(segs[0] || "")) { res.status(400).end("bad provider"); return; }
  const path = "/" + segs.map((s) => encodeURIComponent(s)).join("/");
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) [].concat(v).forEach((x) => qs.append(k, x));
  const out = await fetchUpstream(ORIGIN + path + (qs.toString() ? "?" + qs.toString() : ""));
  res.setHeader("Content-Type", out.type);
  res.setHeader("Cache-Control", out.fail ? "no-store" : out.status === 200 ? `public, s-maxage=${ttl(path)}, stale-while-revalidate=${ttl(path) * 4}, max-age=0` : "public, s-maxage=60");
  if (out.fail && out.status === 503) res.setHeader("Retry-After", "30");
  res.status(out.status).send(out.body);
};
module.exports.fetchUpstream = fetchUpstream;
