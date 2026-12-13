/* DongRun — penormal respons SankaVollerei (https://www.sankavollerei.web.id/anime/).
 * Dikongsi oleh klien (js/api.js, global `Sanka`) dan tools/export.js (require).
 *
 * Bentuk JSON sebenar bagi tiap endpoint tidak dijamin, jadi semuanya dibaca secara TOLERAN:
 *  - senarai judul  : cari array objek yang nampak seperti judul (ada tajuk + slug) di mana-mana dalam respons
 *  - detail         : tajuk/poster/sinopsis/genre/episod dengan banyak nama medan alternatif
 *  - episode        : kumpul semua pautan video (stream/embed/iframe/server/...) dan pautan download
 *  - jadwal         : {Senin:[...]} / [{day, items}] / bersarang
 * Kalau satu endpoint ternyata guna nama medan lain, tambah di senarai alias bahagian ATAS fail ini sahaja.
 */
(function (root, factory) {
  const m = factory();
  if (typeof module === "object" && module.exports) module.exports = m; else root.Sanka = m;
})(typeof self !== "undefined" ? self : this, function () {
  // ---------- alias medan (ubah di sini kalau API guna nama lain) ----------
  const A = {
    slug: ["slug", "id", "endpoint", "genreId", "genre_id", "animeId", "anime_id", "donghuaId", "donghua_id", "episodeId", "episode_id", "link", "url", "href"],
    epSlug: ["slug", "episodeSlug", "episode_slug", "episodeId", "episode_id", "endpoint", "link", "url", "href", "id"], // untuk BARIS episod: `id` numerik DB jangan menang atas slug/pautan
    seriesSlug: ["seriesSlug", "series_slug", "animeSlug", "anime_slug", "animeId", "anime_id", "donghuaSlug", "donghua_slug", "detailSlug", "detail_slug"],
    title: ["title", "name", "judul", "anime_title", "donghua_title"],
    image: ["poster", "image", "thumbnail", "cover", "img", "thumb", "image_url", "imageUrl", "poster_url", "posterUrl"],
    ep: ["latestEpisode", "latest_episode", "episode", "current_episode", "currentEpisode", "episodes", "total_episodes", "totalEpisodes", "episode_count", "eps"],
    status: ["status", "state"],
    type: ["type", "kind", "format"],
    rating: ["rating", "score"],
    synopsis: ["synopsis", "sinopsis", "description", "desc", "overview", "summary"],
    genres: ["genres", "genre", "genreList", "genre_list", "tags"],
    episodes: ["episodes", "episode_list", "episodeList", "list_episode", "chapters", "eps"],
    epNum: ["episode", "number", "ep", "episode_number", "episodeNumber", "no"],
    epDate: ["date", "released", "release_date", "releaseDate", "releaseTime", "createdAt", "published"],
    time: ["time", "jam", "release_time", "releaseTime", "airing_time", "airingTime"],
    day: ["day", "hari"],
  };

  // ---------- helper dasar ----------
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const scalar = (v) => v != null && v !== "" && typeof v !== "object";
  const pick = (o, keys) => { if (!isObj(o)) return ""; for (const k of keys) if (scalar(o[k])) return String(o[k]).trim(); return ""; };
  const httpish = (u) => /^(https?:)?\/\//i.test(String(u || "").trim());
  const fixUrl = (u) => { u = String(u || "").trim(); return u.startsWith("//") ? "https:" + u : u; };
  const lastSeg = (u) => {
    const s = String(u).split(/[?#]/)[0].replace(/\/+$/, "");
    const seg = s.slice(s.lastIndexOf("/") + 1);
    try { return decodeURIComponent(seg); } catch (_) { return seg; }
  };
  const slugOf = (o, keys = A.slug) => { const s = pick(o, keys); return s ? lastSeg(s) : ""; };
  const digits = (v) => { const m = String(v == null ? "" : v).match(/\d+(?:\.\d+)?/); return m ? m[0] : ""; };

  const looksItem = (o) => isObj(o) && !!pick(o, A.title) && !!slugOf(o);

  // semua array "senarai judul" dalam respons (DFS, abaikan blok pagination/meta)
  function candidates(d, out = [], depth = 0) {
    if (depth > 6 || d == null || typeof d !== "object") return out;
    if (Array.isArray(d)) {
      if (d.some(looksItem)) out.push(d);
      else d.forEach((x) => isObj(x) && candidates(x, out, depth + 1));
      return out;
    }
    for (const k of Object.keys(d)) if (!/^(pagination|meta|links|paging)$/i.test(k)) candidates(d[k], out, depth + 1);
    return out;
  }
  // senarai terbesar (halaman senarai biasa)
  const findRows = (d) => candidates(d).sort((a, b) => b.length - a.length)[0] || [];
  // gabungan semua senarai (home yang berpecah ke beberapa bahagian)
  const allRows = (d) => { const seen = new Set(), out = []; candidates(d).flat().forEach((x) => { const s = slugOf(x); if (looksItem(x) && !seen.has(s)) { seen.add(s); out.push(x); } }); return out; };

  // {hasNext: true|false|null, total: n|null}
  function pageInfo(d) {
    const p = isObj(d) ? (d.pagination || (isObj(d.data) && d.data.pagination) || d.paging || null) : null;
    if (!isObj(p)) return { hasNext: null, total: null };
    const flag = ["hasNextPage", "has_next_page", "hasNext", "has_next", "next"].map((k) => p[k]).find((v) => v !== undefined);
    const cur = parseInt(p.currentPage ?? p.current_page ?? p.page, 10), tot = parseInt(p.totalPages ?? p.total_pages ?? p.lastPage ?? p.last_page ?? p.last_visible_page, 10);
    let hasNext = null;
    if (typeof flag === "boolean") hasNext = flag; else if (flag && typeof flag !== "object") hasNext = true;
    else if (cur > 0 && tot > 0) hasNext = cur < tot;
    return { hasNext, total: tot > 0 ? tot : null };
  }

  // ---------- satu judul dalam senarai ----------
  function normItem(i) {
    const img = fixUrl(pick(i, A.image));
    const gen = A.genres.map((k) => i[k]).find(Array.isArray);
    const out = {
      slug: slugOf(i, A.seriesSlug) || slugOf(i),
      title: pick(i, A.title),
      image: img,
      latestEpisode: (() => { const v = pick(i, A.ep); const n = v.length <= 40 ? digits(v) : ""; return n || (String(pick(i, ["slug", "url", "link", "href"])).match(/-episode-(\d+)/i) || [])[1] || ""; })(),
      status: pick(i, A.status),
      type: pick(i, A.type),
      rating: pick(i, A.rating),
    };
    if (gen) out.genres = gen.map((g) => (typeof g === "string" ? g : pick(g, ["name", "title"]))).filter(Boolean);
    return out;
  }
  const normList = (d, all = false) => (all ? allRows(d) : findRows(d)).map(normItem).filter((x) => x.slug && x.title);

  // ---------- detail ----------
  function core(d, depth = 0) {
    if (!isObj(d)) return {};
    if (pick(d, A.title) || depth > 3) return d;
    for (const k of ["detail", "data", "donghua", "anime", "info", "series", "result"]) {
      if (isObj(d[k])) { const c = core(d[k], depth + 1); if (pick(c, A.title)) return { ...d, ...c }; }
    }
    return d;
  }
  const text = (v) => {
    if (typeof v === "string") return v.trim();
    if (Array.isArray(v)) return v.map(text).filter(Boolean).join("\n\n");
    if (isObj(v)) return text(v.paragraphs || v.text || v.content || v.value || "");
    return "";
  };
  function epNumber(e) {
    const n = pick(e, A.epNum), t = pick(e, ["title", "name"]);
    const m = (s) => (String(s).match(/(?:episode|eps?|chapter)[\s._-]*(\d+(?:\.\d+)?)/i) || [])[1] || "";
    if (/^\s*\d+(\.\d+)?\s*$/.test(n)) return n.trim();
    return m(n) || m(t) || m(slugOf(e)) || digits(n) || n || t;
  }
  function normEpisodes(list, prefix = "") {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map((e) => {
      if (typeof e === "string") return { slug: prefix + lastSeg(e), episode: epNumber({ title: e }) || e, date: "", title: "" };
      const sl = slugOf(e, A.epSlug);
      return { slug: sl ? prefix + sl : "", episode: epNumber(e), date: pick(e, A.epDate), title: pick(e, ["title", "name"]) };
    }).filter((e) => e.slug && !seen.has(e.slug) && seen.add(e.slug)); // slug episod kembar (API kadang ulang) dibuang
  }
  // Senarai episod: (1) kunci bernama episode/eps/chapter... (array, atau objek yang membungkus array),
  // (2) kalau tak ada → array objek/string terbesar yang isinya nampak seperti episod (slug/pautan mengandung "episode"/"eps" atau ada nombor episod).
  const KEY_EPS = /^(episodes?|eps|chapters?|(list_?)?episodes?(_?(list|data|items?|entries))?|daftar_?episodes?|episodes?_?data|list)$/i;
  const arrIn = (v) => {
    if (Array.isArray(v)) return v;
    if (isObj(v)) { for (const k of Object.keys(v)) if (Array.isArray(v[k]) && v[k].length) return v[k]; }
    return null;
  };
  const epLike = (e) => {
    if (typeof e === "string") return /episode|eps?[-_ ]?\d/i.test(e);
    if (!isObj(e)) return false;
    const sl = pick(e, A.epSlug), ti = pick(e, ["title", "name", "judul"]);
    return !!(sl || pick(e, A.epNum)) && (/episode|eps?[-_ ]?\d/i.test(sl + " " + ti) || !!pick(e, A.epNum));
  };
  // v54: gabung SEMUA senarai episod dalam respons (bukan hanya satu) — sebahagian API memecah episod ke beberapa kunci / blok
  // (mis. \"episodes\" = terbaru + \"episode_list\" = penuh, atau dipecah per musim), jadi memilih satu sahaja memotong Ep 1–74.
  // Senarai bernama (episodes/eps/…) diterima semua; senarai hasil imbasan dalam hanya diterima kalau slug-nya sesiri dengan senarai utama.
  const epBase = (sl) => String(sl || "").replace(/[-_]?(?:episode|eps?)[-_]?\d+.*$/i, "").replace(/[-_]+$/, "");
  function findEpisodes(d) {
    const named = [], deep = [];
    const pushUnique = (arr, a) => { if (a && a.length && a.some(epLike) && !arr.includes(a)) arr.push(a); };
    for (const k of Object.keys(d)) if (KEY_EPS.test(k) && k !== "list") pushUnique(named, arrIn(d[k]));
    for (const k of Object.keys(d)) if (KEY_EPS.test(k)) pushUnique(named, arrIn(d[k]));
    (function walk(n, depth) {
      if (n == null || typeof n !== "object" || depth > 5) return;
      if (Array.isArray(n)) {
        if (n.length && n.filter(epLike).length >= Math.max(1, n.length * 0.6)) pushUnique(deep, n);
        n.forEach((x) => isObj(x) && walk(x, depth + 1));
        return;
      }
      for (const k of Object.keys(n)) if (!/recommend|related|similar|genre|batch|latest_?eps|sidebar|popular/i.test(k)) walk(n[k], depth + 1);
    })(d, 0);
    const main = named.slice().sort((a, b) => b.length - a.length)[0] || deep.slice().sort((a, b) => b.length - a.length)[0] || [];
    if (!main.length) return [];
    const slugOfEp = (e) => (typeof e === "string" ? lastSeg(e) : slugOf(e, A.epSlug));
    const mainBases = new Set(main.map(slugOfEp).map(epBase).filter(Boolean));
    const out = main.slice();
    const take = (arr, strict) => arr.forEach((a) => {
      if (a === main) return;
      a.forEach((e) => { if (strict && mainBases.size && !mainBases.has(epBase(slugOfEp(e)))) return; out.push(e); });
    });
    take(named, false);
    take(deep, true);
    return out;
  }
  // v54: isi lubang episod. Kalau API hanya memberi sebahagian (mis. mula dari Ep 75) dan slug episod mengikut pola tetap
  // (…-episode-75…), episod 1…max yang tiada dijana dari pola itu (ditanda synth:true). Pola tidak seragam → tidak menjana apa-apa.
  const EP_SLUG_RE = /^(.*?(?:episode|eps?)[-_]?)(\d+)((?:[-_].*)?)$/i;
  function fillEpisodeGaps(list, hint) {
    list = Array.isArray(list) ? list : [];
    const real = [];
    const have = new Set();
    const pat = new Map();
    list.forEach((e) => {
      const m = EP_SLUG_RE.exec(String(e.slug || ""));
      const n = /^\s*\d+\s*$/.test(String(e.episode == null ? "" : e.episode)) ? parseInt(e.episode, 10) : (m ? parseInt(m[2], 10) : NaN);
      if (Number.isFinite(n)) { have.add(n); real.push(n); }
      if (m) { const k = m[1] + "\u0000" + m[3]; pat.set(k, (pat.get(k) || 0) + 1); }
    });
    if (real.length < 3 || !pat.size) return list;
    const [bestKey, cnt] = [...pat.entries()].sort((a, b) => b[1] - a[1])[0];
    if (cnt < Math.max(3, Math.ceil(list.length * 0.9))) return list; // pola campur → jangan meneka
    const [pre, suf] = bestKey.split("\u0000");
    let max = Math.max(...real);
    const h = parseInt(hint, 10);
    if (Number.isFinite(h) && h > max && h <= max + 5) max = h; // jumlah rasmi sedikit lebih besar daripada episod terakhir yang ada
    if (!(max > 0 && max <= 3000)) return list;
    const add = [];
    for (let n = 1; n <= max; n++) if (!have.has(n)) add.push({ slug: pre + n + suf, episode: String(n), date: "", title: "", synth: true });
    return add.length ? add.concat(list) : list;
  }
  function normDetail(raw) {
    const d = core(raw);
    const eps = findEpisodes(d);
    const genres = (A.genres.map((k) => d[k]).find(Array.isArray) || []).map((g) => (typeof g === "string" ? g : pick(g, ["name", "title"]))).filter(Boolean);
    const syn = A.synopsis.map((k) => text(d[k])).find(Boolean) || "";
    const epList = normEpisodes(eps);
    const info = isObj(d.info) ? d.info : {};
    return {
      slug: slugOf(d),
      title: pick(d, A.title),
      image: fixUrl(pick(d, A.image)),
      synopsis: syn,
      rating: pick(d, A.rating) || pick(info, A.rating),
      genres,
      status: pick(d, A.status) || pick(info, A.status),
      type: pick(d, A.type) || pick(info, A.type),
      studio: pick(d, ["studio", "studios"]) || pick(info, ["studio", "studios"]),
      duration: pick(d, ["duration", "durasi"]) || pick(info, ["duration", "durasi"]),
      released: pick(d, ["released", "release", "release_date", "aired"]) || pick(info, ["released", "release", "aired"]),
      country: pick(d, ["country", "negara"]) || pick(info, ["country"]),
      episodes: epList,
      totalEpisodes: pick(d, ["totalEpisodes", "total_episodes", "episode_count", "total"]) || epList.length,
    };
  }

  // ---------- episode: stream + download ----------
  const IMG_EXT = /\.(jpe?g|png|gif|webp|avif|svg|ico)(\?|#|$)/i;
  const DIRECT_EXT = /\.(m3u8|mp4|webm|m4v|mov)(\?|#|$)/i;
  // v40: fail video langsung dikenali bukan hanya dari sambungan .mp4/.m3u8 — juga CDN video (Odcdn dll.) & petunjuk di path/query
  const DIRECT_HOST = /odcdn|googlevideo\.com|googleusercontent\.com|cloudfront\.net|bunnycdn|b-cdn\.net|akamaized\.net/i;
  const EMBED_PATH = /\/(e|v|d|f|embed|embed-\w*|player|watch|file|iframe)\/|\.(html?|php|aspx?)(\?|#|$)/i;
  const HINT_HLS = /\.m3u8|\/hls\/|[?&](type|format|ext)=(m3u8|hls)\b|\/manifest(\.|\/|\?|$)|\/playlist\.m3u/i;
  const HINT_FILE = /\.(mp4|webm|m4v|mov)\b|\/videoplayback|[?&](mime|type)=video|[?&](ext|format)=mp4\b/i;
  const isHlsUrl = (u) => HINT_HLS.test(String(u || ""));
  function isDirect(u) {
    u = String(u || "");
    if (!/^(https?:)?\/\//i.test(u)) return false;
    let x; try { x = new URL(u, "https://x.invalid/"); } catch (_) { return DIRECT_EXT.test(u); }
    if (DIRECT_EXT.test(x.pathname)) return true;
    // v42: Odcdn selalu fail langsung walau path-nya nampak seperti /d/ /v/ /file/ — kecuali halaman web / aset (.html .php .js …)
    if (/odcdn/i.test(x.hostname)) return !/\.(html?|php|aspx?|js|css|json|png|jpe?g|gif|webp|svg|ico)(\?|#|$)/i.test(x.pathname);
    if (EMBED_PATH.test(x.pathname)) return false; // halaman embed / pemutar (walau query-nya bawa .m3u8) → bukan fail
    const q = x.search.replace(/=(https?:|%2F|\/)[^&]*/gi, "="); // abaikan URL lain yang dibawa dalam query
    if (HINT_HLS.test(x.pathname + q) || HINT_FILE.test(x.pathname + q)) return true;
    return DIRECT_HOST.test(x.hostname) && !/\.(js|css|json|png|jpe?g|gif|webp|svg)(\?|$)/i.test(x.pathname);
  }
  // embed yang membungkus fail langsung di query (?url=…m3u8 / ?file=…mp4 / base64) → keluarkan fail-nya supaya diputar pemain DongRun
  function unwrapDirect(u) {
    let x; try { x = new URL(String(u || ""), "https://x.invalid/"); } catch (_) { return ""; }
    const vals = [...x.searchParams.values()];
    if (x.hash.length > 1) { try { vals.push(...new URLSearchParams(x.hash.slice(1)).values()); } catch (_) {} vals.push(x.hash.slice(1)); }
    for (let v of vals) {
      v = String(v || "").trim();
      if (!/^(https?:)?\/\//i.test(v) && /^[A-Za-z0-9+/=_-]{16,}$/.test(v)) { try { const d = atob(v.replace(/-/g, "+").replace(/_/g, "/")); if (/^https?:\/\//i.test(d)) v = d; } catch (_) {} }
      if (/^\/\//.test(v)) v = "https:" + v;
      if (/^https?:\/\//i.test(v) && isDirect(v)) return v;
    }
    return "";
  }
  const DIRECT = { test: isDirect }; // serasi dengan kode lama yang memanggil Sanka.DIRECT.test(u)
  const KEY_STREAM = /stream|embed|iframe|player|server|mirror|video|source|mp4|m3u8|hls|watch/i;
  const KEY_DL = /download|unduh|^dl/i;
  const KEY_SKIP = /^(series|anime|donghua|parent|nav|navigation|recommend\w*|related|comments?|batch|episodes|episode_?list)$|^(next|prev|previous)/i;
  const KEY_IMG = /poster|image|thumb|cover|logo|img|banner/i;
  const QUAL = /(\d{3,4}p|\b4k\b|\bhd\b|\bsd\b|fullhd|full hd)/i;

  function iframeSrc(s) { const m = String(s).match(/<iframe[^>]+src=["']([^"']+)["']/i); return m ? m[1] : ""; }

  function collectStreams(node, inStream, path, out) {
    if (node == null) return;
    if (typeof node === "string") {
      const u = iframeSrc(node) || node;
      if (inStream && httpish(u) && !IMG_EXT.test(u)) out.push(fixUrl(u));
      return;
    }
    if (Array.isArray(node)) { node.forEach((x) => collectStreams(x, inStream, path, out)); return; }
    if (typeof node !== "object") return;
    for (const k of Object.keys(node)) {
      if (KEY_DL.test(k) || KEY_SKIP.test(k) || KEY_IMG.test(k)) continue;
      collectStreams(node[k], inStream || KEY_STREAM.test(k), path.concat(k), out);
    }
  }

  function collectDownloads(node, ctx, key, out) {
    if (node == null) return;
    if (typeof node === "string") {
      if (httpish(node) && !IMG_EXT.test(node) && !/^(url|link|href|src)$/i.test(key || "")) out.push({ language: ctx.quality || "", provider: key || ctx.provider || "Link", quality: "", url: fixUrl(node) });
      else if (httpish(node) && !IMG_EXT.test(node)) out.push({ language: ctx.quality || "", provider: ctx.provider || "Link", quality: "", url: fixUrl(node) });
      return;
    }
    if (Array.isArray(node)) { node.forEach((x) => collectDownloads(x, ctx, key, out)); return; }
    if (typeof node !== "object") return;
    const q = pick(node, ["quality", "resolution", "res"]) || ((pick(node, ["title", "name", "label"]).match(QUAL) || [])[0] || "");
    const here = { quality: q || ctx.quality || "", provider: ctx.provider };
    const url = pick(node, ["url", "link", "href", "download_url", "downloadUrl", "src"]);
    if (httpish(url)) {
      const name = pick(node, ["provider", "host", "server", "name", "label", "title", "site"]);
      out.push({ language: here.quality, provider: name && name !== q ? name : (ctx.provider || "Link"), quality: "", url: fixUrl(url) });
      return;
    }
    for (const k of Object.keys(node)) {
      if (/^(quality|resolution|res|title|name|label)$/i.test(k) && scalar(node[k])) continue;
      const child = node[k];
      const sub = { ...here };
      if (QUAL.test(k)) sub.quality = k.match(QUAL)[0];
      else if (isObj(child) && !/^(urls?|links?|list|items|qualities|downloads?|data)$/i.test(k) && !sub.provider) sub.provider = k;
      collectDownloads(child, sub, typeof child === "string" ? k : "", out);
    }
  }

  function findDownloads(d) {
    const out = [];
    (function walk(n, depth) {
      if (!n || typeof n !== "object" || depth > 6) return;
      if (Array.isArray(n)) { n.forEach((x) => walk(x, depth + 1)); return; }
      for (const k of Object.keys(n)) {
        if (KEY_DL.test(k)) collectDownloads(n[k], { quality: "", provider: "" }, "", out);
        else walk(n[k], depth + 1);
      }
    })(d, 0);
    const seen = new Set();
    return out.filter((x) => x.url && !seen.has(x.url) && seen.add(x.url));
  }

  // ---------- ranking server: yang bisa diputar DI DALAM app dulu, yang menolak iframe paling belakang ----------
  // 0 = fail langsung (.m3u8/.mp4 → pemain DongRun) · 1 = host embed yang dikenal boleh di-iframe · 2 = lain-lain · 9 = dikenal menolak iframe
  const BAD_EMBED = /desustream|anichin|nunadrama/i; // "refused to connect" / 403 dalam iframe — tambah host lain dipisah "|"
  const GOOD_HOSTS = [
    [/(^|\.)mega\.(nz|co\.nz|io)$/i, "Mega"], [/pdrain|pixeldrain/i, "Pdrain"], [/odcdn/i, "Odcdn"], [/(^|\.)ok\.ru$/i, "OK.ru"],
    [/dailymotion|dai\.ly/i, "Dailymotion"], [/mp4upload/i, "Mp4upload"], [/yourupload/i, "YourUpload"], [/krakenfiles/i, "Kraken"],
    [/streamwish|wishfast|hgcloud|swhoi|playerwish/i, "StreamWish"], [/filemoon|moonplayer/i, "Filemoon"], [/vidhide|vidhidepro|filelions/i, "VidHide"],
    [/streamtape|stape/i, "Streamtape"], [/doodstream|dood\.|ds2play/i, "Dood"], [/vidmoly/i, "Vidmoly"], [/mixdrop|mxdrop/i, "Mixdrop"],
    [/acefile/i, "Acefile"], [/drive\.google|docs\.google/i, "GDrive"], [/blogger\.com|blogspot/i, "Blogger"], [/(^|\.)vk\.com$|vkvideo/i, "VK"],
  ];
  const hostOf = (u) => { try { return new URL(fixUrl(u), "https://x.invalid/").hostname.toLowerCase(); } catch (_) { return ""; } };
  const isBadEmbed = (u) => !DIRECT.test(u) && BAD_EMBED.test(hostOf(u));
  const goodHost = (u) => GOOD_HOSTS.find(([re]) => re.test(hostOf(u)));
  // v54: peringkat server = tier tetap + pelajaran dari peranti ini (host yang pernah main → naik, yang berulang gagal → turun).
  // Tier: 0 = Odcdn langsung (paling stabil di lapangan) · 10 = fail langsung lain · 20 = embed dikenal · 30 = lain-lain · 90 = menolak iframe.
  const STAT_KEY = "dr:srvstat", STAT_TTL = 48 * 36e5;
  const readStats = () => { try { return typeof localStorage !== "undefined" ? JSON.parse(localStorage.getItem(STAT_KEY) || "{}") || {} : {}; } catch (_) { return {}; } };
  function noteServer(u, ok) { // dipanggil pemain / app: ok=true bila video benar-benar main, false bila gagal
    const h = hostOf(u); if (!h || typeof localStorage === "undefined") return;
    const st = readStats(), r = st[h] || { ok: 0, bad: 0, t: 0 };
    if (ok) { r.ok = Math.min(r.ok + 1, 20); r.bad = 0; } else r.bad = Math.min(r.bad + 1, 20);
    r.t = Date.now(); st[h] = r;
    try { localStorage.setItem(STAT_KEY, JSON.stringify(st)); } catch (_) {}
  }
  // v59: fail langsung (.mp4/.m3u8/Odcdn) SENTIASA di depan semua embed (jarak tier ≥ 200 > penalti belajar maks +60) → jadi Server 1 (ArtPlayer).
  // Embed yang terkenal "pause bila disentuh" (youtube.googleapis.com / youtube embed) di belakang embed biasa.
  const TOUCHY_EMBED = /(^|\.)youtube(-nocookie)?\.com$|youtube\.googleapis\.com/i;
  // v75: Pixeldrain tetap "fail langsung" (lebih baik dari semua embed) tapi diturunkan SEDIKIT di bawah
  // fail langsung lain — unduhan anonim Pixeldrain memang dihadkan kelajuannya oleh hos itu sendiri, jadi
  // video betul (tidak salah tajuk) tapi lambat buffer. Blogger/Kraken/MEGA/Odcdn biasanya lebih laju.
  const SLOW_DIRECT = /pdrain|pixeldrain/i;
  const baseRank = (u) => {
    if (DIRECT.test(u)) { const h = hostOf(u); const q = /(?:^|\D)(360|480)p?(?:\D|$)/.test(u) ? 4 : /(?:^|\D)1080p?(?:\D|$)/.test(u) ? -1 : 0; return q + (/odcdn/i.test(h) ? 0 : SLOW_DIRECT.test(h) ? 15 : 10); } // v87: fail 360/480p di belakang
    return isBadEmbed(u) ? 290 : TOUCHY_EMBED.test(hostOf(u)) ? 260 : goodHost(u) ? 220 : 230;
  };
  // v92: pemain VK (vk.com / vkvideo.ru) = SERVER UTAMA. Kalau episod ada sumber VK, ia sentiasa di depan semua (fail langsung & embed lain jadi cadangan).
  const isVK = (u) => /(^|\.)(vk\.com|vk\.ru|vkvideo\.ru)$/i.test(hostOf(u));
  function rankStream(u) {
    if (typeof window !== "undefined" && window.DR_VK && window.DR_VK[u]) return -2000; // v95: fail langsung hasil /api/resolve dari VK = paling utama (pemain DongRun penuh)
    if (isVK(u)) return -1000; // lalu iframe VK (kawalan DongRun lewat API VK)
    let r = baseRank(u);
    const rec = readStats()[hostOf(u)];
    if (rec && Date.now() - rec.t < STAT_TTL) { if (rec.bad >= 2 && rec.bad > rec.ok) r += 60; else if (rec.ok > 0 && rec.bad === 0) r -= 5; }
    return r;
  }
  const streamLabel = (u) => {
    if (DIRECT.test(u)) { const h = hostOf(u).replace(/^www\./, "").split(".").slice(-2, -1)[0]; return /odcdn/i.test(hostOf(u)) ? "Odcdn" : (h ? h[0].toUpperCase() + h.slice(1) : "Direct"); }
    const g = goodHost(u); if (g) return g[1];
    const h = hostOf(u).replace(/^www\./, "").split(".").slice(-2, -1)[0] || "Server";
    return h[0].toUpperCase() + h.slice(1);
  };
  // halaman "file" Mega tidak boleh di-iframe; versi /embed/ memang disediakan untuk itu
  const fixStream = (u) => {
    u = fixUrl(u);
    return u.replace(/^(https?:\/\/mega\.nz)\/file\/([^#?]+)#(.+)$/i, "$1/embed/$2#$3").replace(/^(https?:\/\/mega\.nz)\/#!([^!]+)!(.+)$/i, "$1/embed#!$2!$3");
  };

  // v42: kutip SEMUA pautan video langsung di mana-mana dalam respons — termasuk di bawah "download" / kunci yang tak dikenali —
  // supaya episod yang ada satu saja server direct (.mp4 / .m3u8 / Odcdn) tetap dapat pemain DongRun (jadi Server 1 / "DR").
  const KEY_NOVIDEO = /^(series|anime|donghua|parent|nav|navigation|recommend\w*|related|comments?|batch|episodes|episode_?list)$|^(next|prev|previous)|poster|image|thumb|cover|logo|img|banner/i;
  const qualityOf = (s) => { const m = String(s || "").match(/(\d{3,4})p|\b(4k)\b/i); return m ? (m[2] ? 2160 : +m[1]) : 0; };
  function collectDirectAny(node, qual, out, depth = 0) {
    if (node == null || depth > 9) return;
    if (typeof node === "string") {
      const u = fixUrl(iframeSrc(node) || node);
      if (httpish(u) && !IMG_EXT.test(u)) {
        const dd = unwrapDirect(u), hit = isDirect(u) ? u : dd;
        if (hit) out.push({ url: hit, q: qual });
      }
      return;
    }
    if (Array.isArray(node)) { node.forEach((x) => collectDirectAny(x, qual, out, depth + 1)); return; }
    if (typeof node !== "object") return;
    for (const k of Object.keys(node)) {
      if (KEY_NOVIDEO.test(k)) continue;
      collectDirectAny(node[k], qualityOf(k) || qual, out, depth + 1);
    }
  }

  // v54: cadangan terakhir — kutip pautan pemutar dari mana-mana medan (abaikan poster/download/siri berkaitan)
  function collectLoose(node, out, depth) {
    if (node == null || depth > 8) return;
    if (typeof node === "string") {
      const u = fixUrl(iframeSrc(node) || node.trim());
      if (httpish(u) && !IMG_EXT.test(u) && (isDirect(u) || goodHost(u) || iframeSrc(node))) out.push(u);
      return;
    }
    if (Array.isArray(node)) { node.forEach((x) => collectLoose(x, out, depth + 1)); return; }
    if (typeof node !== "object") return;
    for (const k of Object.keys(node)) { if (KEY_DL.test(k) || KEY_NOVIDEO.test(k)) continue; collectLoose(node[k], out, depth + 1); }
  }

  function normWatch(raw) {
    const d = isObj(raw) && isObj(raw.data) && !pick(raw, A.title) ? { ...raw, ...raw.data } : (raw || {});
    const found = [];
    collectStreams(d, false, [], found);
    // direct di luar bahagian stream (mis. senarai download Odcdn): kualiti tertinggi dulu, maksimum 3 supaya dropdown tak membengkak
    const extra = [];
    collectDirectAny(d, 0, extra);
    const seenX = new Set(found.map(fixStream));
    extra.map((x, i) => ({ ...x, i })).sort((a, b) => b.q - a.q || a.i - b.i)
      .filter((x) => { const u = fixStream(x.url); return u && !seenX.has(u) && seenX.add(u); }).slice(0, 3).forEach((x) => found.push(x.url));
    // v54: tiada satu pun stream terjumpa lewat kunci bernama → imbas SEMUA teks: iframe src, pautan host pemutar dikenal, atau fail langsung
    if (!found.length) collectLoose(d, found, 0);
    const uniq = [...new Set(found.flatMap((u) => { const d = unwrapDirect(u); return d ? [d, u] : [u]; }).map(fixStream))];
    const ordered = uniq.map((u, i) => [u, i]).sort((x, y) => rankStream(x[0]) - rankStream(y[0]) || x[1] - y[1]).map((x) => x[0]); // stabil: urutan API dipertahankan dalam peringkat sama
    const sObj = ["series", "anime", "donghua", "parent"].map((k) => d[k]).find(isObj);
    const sSlug = (sObj && slugOf(sObj)) || slugOf(d, A.seriesSlug.filter((k) => k !== "id"));
    return {
      title: pick(d, A.title),
      episode: epNumber(d),
      slug: slugOf(d, ["slug", "episodeId", "episode_id", "id"]),
      series: sSlug ? { slug: sSlug, title: (sObj && pick(sObj, A.title)) || pick(d, ["seriesTitle", "series_title", "animeTitle"]) } : null,
      streams: ordered,
      downloads: findDownloads(d),
    };
  }

  // ---------- jadwal ----------
  const DAYS = { senin: "Monday", selasa: "Tuesday", rabu: "Wednesday", kamis: "Thursday", jumat: "Friday", "jum'at": "Friday", sabtu: "Saturday", minggu: "Sunday", ahad: "Sunday" };
  const EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dayKey = (v) => { const s = String(v || "").trim().toLowerCase(); return DAYS[s] || EN.find((d) => d.toLowerCase() === s) || null; };
  function normSchedule(d) {
    const out = {};
    EN.forEach((k) => (out[k] = []));
    (function walk(n, day, depth) {
      if (n == null || typeof n !== "object" || depth > 7) return;
      if (Array.isArray(n)) { n.forEach((x) => walk(x, day, depth + 1)); return; }
      const own = dayKey(pick(n, A.day));
      if (own) { for (const k of Object.keys(n)) if (typeof n[k] === "object") walk(n[k], own, depth + 1); return; }
      if (day && looksItem(n)) { out[day].push({ ...normItem(n), time: pick(n, A.time), episode: digits(pick(n, ["episode", "ep", "latestEpisode"])) }); return; }
      for (const k of Object.keys(n)) walk(n[k], dayKey(k) || day, depth + 1);
    })(d, null, 0);
    return out;
  }

  // v57: buang tajuk yang melekat di awal sinopsis ("JudulTujuh tahun…"); ayat biasa "Judul adalah…" dikekalkan
  function cleanSynopsis(syn, title) {
    const s = String(syn || "").trim(), t = String(title || "").trim();
    const names = [t, t.replace(/\s*(subtitle indonesia|sub indo)\s*$/i, ""), t.replace(/\s*(season\s*\d+|s\d+)\b.*$/i, "")];
    for (const n of names) {
      if (n.length < 4 || s.slice(0, n.length).toLowerCase() !== n.toLowerCase()) continue;
      const rest = s.slice(n.length);
      if (/^[A-Z“"]/.test(rest) || /^\s*([:|–—\n]|-\s)/.test(rest)) return rest.replace(/^[\s:|–—-]+/, "");
    }
    return s;
  }
  const noDup = (t) => String(t || "").replace(/^\s*(.{4,}?)(?:\s*[-–—:|]?\s*\1)+(?=$|\s|[(\[:–-])/i, "$1").trim();
  const clean = (f) => (...a) => { const o = f(...a); if (o && o.title) o.title = noDup(o.title); return o; };
  return { cleanSynopsis, noDup, A, findEpisodes, fillEpisodeGaps, noteServer, isDirect, isHlsUrl, unwrapDirect, rankStream, isVK, streamLabel, isBadEmbed, fixStream, isObj, pick, slugOf, digits, normItem: clean(normItem), normList: (...a) => normList(...a).map((x) => ({ ...x, title: noDup(x.title) })), normDetail: clean(normDetail), normEpisodes, normWatch, normSchedule, findRows, allRows, pageInfo, fixUrl, DIRECT, EN };
});
