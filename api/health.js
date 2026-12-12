// Vercel function — /api/health: diagnostik cepat (apakah IP Vercel diterima SankaVollerei? apakah /api/dl wujud?)
const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";
module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Cache-Control", "no-store");
  let sanka;
  try {
    const r = await fetch("https://www.sankavollerei.web.id/anime/donghua/ongoing/1", { headers: { Accept: "application/json", "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    sanka = { status: r.status, snippet: (await r.text()).slice(0, 160) };
  } catch (e) { sanka = { error: String(e.message) }; }
  res.status(200).json({ proxy: "aktif (vercel)", dl: true, sanka });
};
