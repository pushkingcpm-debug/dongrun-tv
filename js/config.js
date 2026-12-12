// v46 — alamat proxy luar (egress BUKAN Cloudflare) untuk SankaVollerei + gambar.
// Isi setelah deploy proxy/valtown-proxy.ts (Val Town) atau proxy/deno-proxy.ts, contoh: "https://dongrun-proxy.deno.dev"  (tanpa garis miring di hujung)
// Kosongkan ("") untuk tidak memakai proxy luar.
window.DR_PROXY = "";
// v49: proxy ini juga dipakai butang Download (/api/dl) untuk muat turun .mp4 terus ke peranti. Kosong = fail dibuka di tab baru.
// v51: kalau app dihos di Vercel, biarkan DR_PROXY = "" — /sanka, /api/img & /api/dl semuanya same-origin (api/*.js + vercel.json).
