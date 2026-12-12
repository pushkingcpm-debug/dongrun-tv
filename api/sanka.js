// v54 — Vercel function: /sanka/* → https://www.sankavollerei.web.id/anime/*
// Gantikan rewrite polos lama (yang hanya meneruskan header klien). Di sini permintaan ke sumber dihantar dengan
// set header pelayar PENUH (User-Agent, Accept-Language, Referer, Origin, Sec-Fetch-*, sec-ch-ua), diulang dengan
// profil lain kalau ditolak, dan balasan "IP banned / Cloudflare challenge" tidak diteruskan sebagai 200.
// Hasil baik di-cache di CDN Vercel (s-maxage) supaya kuota anti-spam sumber jarang tersentuh.
const ORIGIN = "https://www.sankavollerei.web.id/anime";
const SITE = "https://www.sankavollerei.web.id";
const PROFILES = [
  { // Chrome Android
    "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    Referer: SITE + "/", Origin: SITE,
    "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Site": "same-origin",
    "sec-ch-ua": '"Chromium";v="126", "Not.A/Brand";v="24", "Google Chrome";v="126"', "sec-ch-ua-mobile": "?1", "sec-ch-ua-platform": '"Android"',
    "Cache-Control": "no-cache", Pragma: "no-cache",
  },
  { // Chrome desktop
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
    Referer: SITE + "/anime/", Origin: SITE,
    "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Site": "same-origin",
    "sec-ch-ua": '"Chromium";v="126", "Not.A/Brand";v="24", "Google Chrome";v="126"', "sec-ch-ua-mobile": "?0", "sec-ch-ua-platform": '"Windows"',
  },
  { // minimal (sebahagian WAF lebih suka tanpa Origin)
    "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    Accept: "application/json", "Accept-Language": "id-ID,id;q=0.9", Referer: SITE + "/",
  },
];
const BLOCKED = /banned|suspicious activity|just a moment|cf-chl|attention required|access denied|captcha/i;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Allow-Headers": "*" };
// masa cache CDN ikut jenis laluan
const ttl = (p) => (/^\/[^/]+\/(episode|watch)\//.test(p) ? 120 : /\/(detail|anime)\//.test(p) ? 300 : /schedule/.test(p) ? 900 : 120);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const looksJson = (t) => { const s = String(t).trimStart(); return s.startsWith("{") || s.startsWith("["); };

async function fetchUpstream(target) {
  let last = { status: 502, msg: "upstream tidak terjangkau" };
  const deadline = Date.now() + 20000; // v56: jumlah masa semua cubaan < had klien & maxDuration
  for (let i = 0; i < PROFILES.length && deadline - Date.now() > 1500; i++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), Math.min(9000, deadline - Date.now()));
    try {
      const r = await fetch(target, { headers: PROFILES[i], redirect: "follow", signal: ac.signal });
      const body = await r.text();
      clearTimeout(timer);
      const head = body.slice(0, 2000);
      if (BLOCKED.test(head) && !looksJson(body)) { last = { status: 503, msg: "sumber menyekat IP proxy sementara" }; await sleep(250); continue; }
      if (r.status === 404 && looksJson(body)) return { status: 404, body, type: "application/json" }; // 404 sah → jangan ulang
      if (r.ok && looksJson(body)) return { status: 200, body, type: "application/json; charset=utf-8" };
      last = { status: r.status >= 400 ? r.status : 502, msg: "upstream " + r.status + (r.ok ? " bukan JSON" : "") };
      if (r.status === 429) await sleep(500 * (i + 1));
    } catch (e) { clearTimeout(timer); last = { status: 502, msg: "upstream tidak terjangkau: " + String((e && e.message) || e) }; }
  }
  return { status: [403, 429, 503].includes(last.status) ? 503 : 502, body: JSON.stringify({ success: false, status: "error", message: last.msg }), type: "application/json", fail: true };
}

const handler = async (req, res) => {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "GET" && req.method !== "HEAD") { res.status(405).end("method not allowed"); return; }
  const q = { ...(req.query || {}) };
  // v56: laluan datang daripada rewrite vercel.json (?__p=donghua/ongoing/1)
  const segs = [].concat(q.__p || []).join("/").split("/").filter(Boolean);
  delete q.__p; delete q.path;
  if (segs.some((s) => s === ".." || s === ".")) { res.status(400).end("bad path"); return; }
  const path = "/" + segs.map((s) => encodeURIComponent(s)).join("/");
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) [].concat(v).forEach((x) => qs.append(k, x));
  const target = ORIGIN + path + (qs.toString() ? "?" + qs.toString() : "");
  const out = await fetchUpstream(target);
  res.setHeader("Content-Type", out.type);
  res.setHeader("Cache-Control", out.fail ? "no-store" : out.status === 200 ? `public, s-maxage=${ttl(path)}, stale-while-revalidate=${ttl(path) * 4}, max-age=0` : "public, s-maxage=60");
  if (out.fail && out.status === 503) res.setHeader("Retry-After", "30");
  res.status(out.status).send(out.body);
};

module.exports = handler;
module.exports.fetchUpstream = fetchUpstream;
module.exports.ORIGIN = ORIGIN;
