// v63 — Vercel function: /api/resolve?u=<url halaman embed> → {ok, url, kind, via}
// Ambil halaman embed dari sisi server, cari URL video langsung (.m3u8 / .mp4) lalu pulangkan supaya pemain DongRun
// (ArtPlayer) boleh main terus tanpa iframe/iklan. Hos yang tak dikenali → {ok:false} dan app jatuh balik ke iframe.
// Tiada hos yang dikodkan keras kecuali Dailymotion (API metadata awam). Tambah pengurai khusus dalam HOSTS bila perlu.
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i;
const cache = new Map(); // url → { t, v }
const TTL = 5 * 60 * 1000;

async function get(url, referer, ms = 8000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/json,*/*", "Accept-Language": "id-ID,id;q=0.9,en;q=0.8", ...(referer ? { Referer: referer } : {}) }, redirect: "follow", signal: ac.signal });
    if (!r.ok) return "";
    const txt = await r.text();
    return txt.length > 2_000_000 ? txt.slice(0, 2_000_000) : txt;
  } catch (_) { return ""; } finally { clearTimeout(timer); }
}

// Dean Edwards p.a.c.k.e.r. — banyak pemain embed membungkus JS-nya begini
function unpack(src) {
  const out = [];
  const re = /\}\s*\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:[^'\\]|\\.)*)'\.split\('\|'\)/g;
  let m;
  while ((m = re.exec(src))) {
    const payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\"), base = +m[2], words = m[4].split("|");
    const enc = (n) => (n < base ? "" : enc(Math.floor(n / base))) + ((n %= base) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
    const dict = {};
    let c = +m[3];
    while (c--) dict[enc(c)] = words[c] || enc(c);
    out.push(payload.replace(/\b\w+\b/g, (w) => dict[w] || w));
  }
  return out.join("\n");
}

const clean = (u) => u.replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/&amp;/g, "&").replace(/\\+$/, "");
function findMedia(text) {
  const t = clean(text);
  const found = new Set();
  const re = /https?:\/\/[^\s"'<>\\()]+?\.(m3u8|mp4)(?:\?[^\s"'<>\\()]*)?/gi;
  let m;
  while ((m = re.exec(t))) found.add(m[0]);
  // pola "file":"…", sources:[{src:"…"}] tanpa sambungan jelas
  const re2 = /["'](?:file|src|source|hls|url)["']\s*:\s*["'](https?:\/\/[^"']+)["']/gi;
  while ((m = re2.exec(t))) if (/m3u8|mp4|\/hls\/|videoplayback/i.test(m[1])) found.add(m[1]);
  const list = [...found].filter((u) => !/\.(jpg|png|webp|vtt|srt)\b/i.test(u) && !/\/ads?\/|preroll|doubleclick/i.test(u));
  const hls = list.find((u) => /\.m3u8/i.test(u));
  return hls ? { url: hls, kind: "hls" } : list[0] ? { url: list[0], kind: "file" } : null;
}

const HOSTS = [
  { // Dailymotion: metadata awam → HLS
    test: /(^|\.)(dailymotion\.com|dai\.ly)$/i,
    async run(u) {
      const id = (u.pathname.match(/\/(?:embed\/)?video\/([a-z0-9]+)/i) || u.pathname.match(/^\/([a-z0-9]+)$/i) || [])[1];
      if (!id) return null;
      const j = await get("https://www.dailymotion.com/player/metadata/video/" + id, "https://www.dailymotion.com/");
      try {
        const q = JSON.parse(j).qualities || {};
        const a = (q.auto || [])[0];
        if (a && a.url) return { url: a.url, kind: "hls", via: "dailymotion" };
      } catch (_) {}
      return null;
    },
  },
];

async function generic(u, depth = 0) {
  const html = await get(u.href, u.origin + "/");
  if (!html) return null;
  const hit = findMedia(html) || findMedia(unpack(html));
  if (hit) return { ...hit, via: "page" };
  if (depth < 1) { // satu lapis iframe bersarang
    const fr = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (fr) { try { const n = new URL(fr[1].replace(/&amp;/g, "&"), u.href); if (/^https?:$/.test(n.protocol) && !PRIVATE.test(n.hostname)) return generic(n, depth + 1); } catch (_) {} }
  }
  return null;
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") { res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS"); res.setHeader("Access-Control-Allow-Headers", "*"); res.status(204).end(); return; }
  const q = req.query || {};
  if (q.probe) { res.status(204).end(); return; }
  let u;
  try { u = new URL(String(q.u || "")); } catch { res.status(400).json({ ok: false, error: "bad url" }); return; }
  if (!/^https?:$/.test(u.protocol) || PRIVATE.test(u.hostname)) { res.status(400).json({ ok: false, error: "bad url" }); return; }
  const hit = cache.get(u.href);
  if (hit && Date.now() - hit.t < TTL) { res.status(200).json(hit.v); return; }
  let r = null;
  try {
    const h = HOSTS.find((x) => x.test.test(u.hostname));
    if (h) r = await h.run(u);
    if (!r) r = await generic(u);
  } catch (_) {}
  const v = r && r.url ? { ok: true, url: r.url, kind: r.kind, via: r.via } : { ok: false };
  if (cache.size > 300) cache.clear();
  cache.set(u.href, { t: Date.now(), v: v.ok ? v : { ok: false } });
  res.status(200).json(v);
};
