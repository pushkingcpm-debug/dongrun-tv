// Vercel function — /api/health: diagnostik cepat.
//   /api/health                         → IP Vercel diterima SankaVollerei? /api/dl & /api/stream wujud?
//   /api/health?d=<slug>&s=donghua      → semak SATU judul: jumlah episod terbaca, Ep terkecil/terbesar, lubang, kunci respons
//                                         (s = donghua | oploverz | donghub | animekuindo; endpoint detail ikut sumber)
const Sanka = require("../js/sanka.js");
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const SITE = "https://www.sankavollerei.web.id";
const H = { Accept: "application/json", "User-Agent": UA, "Accept-Language": "id-ID,id;q=0.9,en;q=0.8", Referer: SITE + "/", Origin: SITE };
const DETAIL = { donghua: "/donghua/detail/", oploverz: "/oploverz/anime/", donghub: "/donghub/detail/", animekuindo: "/animekuindo/detail/" };
const shape = (o, dep = 0) => (o && typeof o === "object" && dep < 3
  ? Object.fromEntries(Object.keys(o).slice(0, 30).map((k) => [k, Array.isArray(o[k]) ? `array(${o[k].length})` : o[k] && typeof o[k] === "object" ? shape(o[k], dep + 1) : typeof o[k]]))
  : typeof o);

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Cache-Control", "no-store");
  const q = req.query || {};
  if (q.d) {
    const src = DETAIL[q.s] ? q.s : "donghua";
    try {
      const r = await fetch(SITE + "/anime" + DETAIL[src] + encodeURIComponent(String(q.d)), { headers: H, signal: AbortSignal.timeout(12000) });
      const raw = await r.json();
      const d = Sanka.normDetail(raw);
      const nums = d.episodes.map((e) => parseFloat(e.episode)).filter(Number.isFinite).sort((a, b) => a - b);
      const filled = Sanka.fillEpisodeGaps(d.episodes, d.totalEpisodes);
      res.status(200).json({ http: r.status, title: d.title, episodesRead: d.episodes.length, min: nums[0] ?? null, max: nums[nums.length - 1] ?? null,
        totalEpisodesField: d.totalEpisodes, afterGapFill: filled.length, synthesized: filled.length - d.episodes.length,
        firstSlugs: d.episodes.slice(0, 3).map((e) => e.slug), lastSlugs: d.episodes.slice(-3).map((e) => e.slug), structure: shape(raw) });
    } catch (e) { res.status(200).json({ error: String(e.message) }); }
    return;
  }
  let sanka;
  try {
    const r = await fetch(SITE + "/anime/donghua/ongoing/1", { headers: H, signal: AbortSignal.timeout(8000) });
    sanka = { status: r.status, snippet: (await r.text()).slice(0, 160) };
  } catch (e) { sanka = { error: String(e.message) }; }
  res.status(200).json({ proxy: "aktif (vercel)", version: 59, dl: true, stream: true, sanka });
};
