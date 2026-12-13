/* DongRun API client (v38) — sumber: SankaVollerei https://www.sankavollerei.web.id/anime/
 *   Donghua : <ORIGIN>/donghua/{home,ongoing,completed,latest,schedule,az-list/:huruf,search/:kw,detail/:slug,episode/:slug}
 *   Anime   : <ORIGIN>/oploverz/{home,ongoing,completed,schedule,list,search/:query,anime/:slug,episode/:slug}
 * SEMUA request lewat proxy same-origin `/sanka/*` (_worker.js / netlify.toml / vercel.json) — browser TIDAK pernah memanggil
 * SankaVollerei langsung, jadi IP pengguna tidak terlihat oleh anti-spam mereka dan hasilnya di-cache di tepi. Respons dibaca toleran lewat js/sanka.js.
 * Judul Anime diberi slug berawalan "anime~" supaya route (#/anime/:slug, #/watch/:slug) tahu sumbernya.
 */
const DongRunAPI = (() => {
  // v45: Cloudflare diblokir sumber (403 "IP permanently banned") → browser pengguna memanggil SankaVollerei LANGSUNG (IP pengguna sendiri),
  // proxy same-origin /sanka hanya cadangan (kalau CORS gagal / jaringan menolak). Alamat sumber juga di _worker.js / netlify.toml / vercel.json.
  const DIRECT_BASE = "https://www.sankavollerei.web.id/anime";
  const EXT = String((typeof window !== "undefined" && window.DR_PROXY) || "").replace(/\/+$/, "");
  // v46: proxy luar (egress bukan Cloudflare) → proxy same-origin → langsung (butuh CORS dari sumber; biasanya ditolak)
  const ORIGINS = [...(EXT ? [EXT + "/sanka"] : []), "/sanka", DIRECT_BASE];
  // v64: senplay.web.id — Donghive & AnimeXin (resolver di server mereka: /episode/:slug/stream → fail langsung .m3u8/.mp4)
  const SEN_SRC = new Set(["dhive", "axin", "otakudesu", "animasu", "winbu"]);
  const ANIME_SEN = new Set(["otakudesu", "animasu", "winbu"]); // v67: tiga penyedia anime senplay
  const SEN_BY_PFX = { "dhv~": "dhive", "axn~": "axin", "otk~": "otakudesu", "asu~": "animasu", "wnb~": "winbu" };
  const senOf = (s) => SEN_BY_PFX[String(s || "").slice(0, 4)] || "";
  const SEN_ORIGINS = ["/senplay", "https://senplay.web.id/api"]; // same-origin proxy dulu, langsung (kalau CORS dibolehkan) sebagai cadangan
  let senIdx = 0;
  const ROOT = { donghua: "/donghua", anime: "/oploverz", donghub: "/donghub", kuindo: "/animekuindo", dhive: "/donghive", axin: "/animexin", otakudesu: "/otakudesu", animasu: "/animasu", winbu: "/winbu" }; // v44: Anime = SankaVollerei Oploverz → /sanka/oploverz/*
  // {p} = halaman (dibuang bila 1), {q} kata kunci, {slug}, {letter}
  const PATHS = {
    donghua: {
      home: ["/home/{p}"], latest: ["/latest/{p}"], ongoing: ["/ongoing/{p}"], completed: ["/completed/{p}"],
      schedule: ["/schedule"], az: ["/az-list/{letter}/{p}"], search: ["/search/{q}/{p}"],
      detail: ["/detail/{slug}"], episode: ["/episode/{slug}"],
    },
    anime: { // v44 — Oploverz: /anime/oploverz/{home,ongoing,completed,schedule,list,search/:query,anime/:slug,episode/:slug}
      home: ["/home"], latest: ["/home"],
      // bentuk halaman tak dijamin: /x/2 atau /x?page=2 — dicoba berurutan; calon yang mengulang halaman 1 dilewati (lihat liveList)
      ongoing: ["/ongoing/{p}", "/ongoing?page={p}"],
      completed: ["/completed/{p}", "/completed?page={p}"],
      list: ["/list"], // katalog A–Z penuh
      genres: [], genre: [], // Oploverz tidak punya endpoint genre
      schedule: ["/schedule"], search: ["/search/{q}"],
      detail: ["/anime/{slug}"], episode: ["/episode/{slug}"],
    },
    // v47 — Animekuindo: /anime/animekuindo/{home,schedule,latest,popular,movie,search/:query,genres,detail/:slug} (+ /episode/:slug dugaan, belum terdokumentasi)
    kuindo: {
      home: ["/home"], latest: ["/latest/{p}", "/latest?page={p}"],
      popular: ["/popular/{p}", "/popular?page={p}"], movie: ["/movie/{p}", "/movie?page={p}"],
      genres: ["/genres"], genre: ["/genre/{slug}/{p}", "/genre/{slug}?page={p}", "/genres/{slug}/{p}", "/genres/{slug}?page={p}"],
      schedule: ["/schedule"], search: ["/search/{q}"],
      detail: ["/detail/{slug}"], episode: ["/episode/{slug}", "/watch/{slug}"],
    },
    // v46 — Donghub: /anime/donghub/{home,latest,popular,movie,schedule,genre/:slug,detail/:slug,episode/:slug}
    donghub: {
      home: ["/home"], latest: ["/latest/{p}", "/latest?page={p}"],
      popular: ["/popular/{p}", "/popular?page={p}"], movie: ["/movie/{p}", "/movie?page={p}"],
      genre: ["/genre/{slug}/{p}", "/genre/{slug}?page={p}"], schedule: ["/schedule"],
      detail: ["/detail/{slug}"], episode: ["/episode/{slug}"], search: ["/search/{q}"],
    },
  };
  // v64 — Donghive: /donghive/manga/{latest,ongoing,completed,popular,genre/:g,type/:t,...}, /manga/:slug, /episode/:slug, /episode/:slug/stream, /schedule, /search
  //        AnimeXin: /animexin/anime/{latest,ongoing,completed,popular,genre/:g,...}, /anime/:slug, /episode/:slug, /episode/:slug/stream, /schedule, /search
  // Parameter halaman/kata kunci belum terdokumentasi di tangkapan layar → beberapa calon dicoba berurutan (lihat call()).
  const senPaths = (seg) => ({
    home: [`/${seg}/latest?page={p}`, `/${seg}/latest`], latest: [`/${seg}/latest?page={p}`, `/${seg}/latest/{p}`],
    ongoing: [`/${seg}/ongoing?page={p}`, `/${seg}/ongoing/{p}`], completed: [`/${seg}/completed?page={p}`, `/${seg}/completed/{p}`],
    popular: [`/${seg}/popular?page={p}`, `/${seg}/popular/{p}`], movie: [`/${seg}/type/movie?page={p}`, `/${seg}/type/movie/{p}`],
    genre: [`/${seg}/genre/{slug}?page={p}`, `/${seg}/genre/{slug}/{p}`], schedule: ["/schedule"],
    search: ["/search?q={q}", "/search?keyword={q}", "/search?query={q}", "/search?s={q}", `/${seg}/search?q={q}`],
    detail: [`/${seg}/{slug}`], episode: ["/episode/{slug}"], stream: ["/episode/{slug}/stream"],
  });
  PATHS.dhive = senPaths("manga");
  PATHS.axin = senPaths("anime");
  // v67 — anime: Otakudesu (12 ep), Animasu (15), Winbu (14). Semua ada /episode/:slug/stream (resolver senplay).
  const pg = (base) => [base + "?page={p}", base + "/{p}"];
  const srch = (pre) => ["q", "keyword", "query", "s"].map((k) => `${pre}/search?${k}={q}`);
  PATHS.otakudesu = {
    home: pg("/anime/latest"), latest: pg("/anime/latest"), ongoing: pg("/anime/ongoing"), completed: pg("/anime/completed"),
    genre: ["/anime/genre/{slug}?page={p}", "/anime/genre/{slug}/{p}"], genres: ["/anime/genres"], search: srch("/anime"),
    detail: ["/anime/{slug}"], episode: ["/episode/{slug}"], stream: ["/episode/{slug}/stream"],
  };
  PATHS.animasu = {
    home: pg("/anime/latest"), latest: pg("/anime/latest"), ongoing: pg("/anime/ongoing"), completed: pg("/anime/completed"), upcoming: pg("/anime/upcoming"),
    movie: pg("/anime/movies"), genre: ["/anime/genre/{slug}?page={p}", "/anime/genre/{slug}/{p}"], genres: ["/anime/genres"], schedule: ["/schedule"], search: srch("/anime"),
    detail: ["/anime/{slug}"], episode: ["/episode/{slug}"], stream: ["/episode/{slug}/stream"],
  };
  PATHS.winbu = {
    home: pg("/anime/latest"), latest: pg("/anime/latest"), popular: pg("/anime/popular"), movie: pg("/film/latest"), schedule: ["/schedule"],
    search: [...srch("/anime"), "/search?q={q}"], detail: ["/anime/{slug}", "/series/{slug}"], episode: ["/episode/{slug}"], stream: ["/episode/{slug}/stream"],
  };
  const AP = "anime~", HP = "hub~", KP = "kuindo~", DP = "dhv~", XP = "axn~"; // awalan slug: anime~ = Oploverz, kuindo~ = Animekuindo (Anime), hub~ = Donghub (Donghua)
  const isKuindo = (s) => String(s || "").startsWith(KP);
  const isSen = (s) => !!senOf(s);
  const isAnime = (s) => String(s || "").startsWith(AP) || isKuindo(s) || ANIME_SEN.has(senOf(s)); // semua judul Anime (Oploverz + Animekuindo)
  const isHub = (s) => String(s || "").startsWith(HP);
  const rawSlug = (s) => { s = String(s || ""); return s.startsWith(AP) ? s.slice(AP.length) : isKuindo(s) ? s.slice(KP.length) : isHub(s) ? s.slice(HP.length) : String(s).startsWith(DP) ? s.slice(DP.length) : String(s).startsWith(XP) ? s.slice(XP.length) : senOf(s) ? s.slice(4) : s; };
  const srcOf = (s) => (isKuindo(s) ? "kuindo" : senOf(s) ? senOf(s) : String(s || "").startsWith(AP) ? "anime" : isHub(s) ? "donghub" : String(s || "").startsWith(DP) ? "dhive" : String(s || "").startsWith(XP) ? "axin" : "donghua");
  const PFX = { anime: AP, kuindo: KP, donghub: HP, donghua: "", dhive: DP, axin: XP, otakudesu: "otk~", animasu: "asu~", winbu: "wnb~" };

  const LOCAL_URL = "/data/donghua.json";
  const cache = new Map();
  const CACHE_TTL = 5 * 60 * 1000;
  const LS = "dr:c:";
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(LS + k)); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { const s = JSON.stringify(v); if (s.length < 600000) localStorage.setItem(LS + k, s); } catch (_) {} };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // origin yang terakhir berhasil diingat (sesi + localStorage) supaya tak membuang waktu mencoba jalur yang gagal setiap kali
  let originIdx = 0;
  try { const o = JSON.parse(localStorage.getItem("dr:origin3") || "null"); const k = o ? ORIGINS.indexOf(o.o) : -1; if (k >= 0 && Date.now() - o.t < 6 * 36e5) originIdx = k; } catch (_) {}
  const setOrigin = (i) => { if (i === originIdx) return; originIdx = i; try { localStorage.setItem("dr:origin3", JSON.stringify({ o: ORIGINS[i], t: Date.now() })); } catch (_) {} };

  const fill = (tpl, v) => {
    let t = tpl;
    if (!(v.p > 1)) t = t.replace(/\/\{p\}/g, "").replace(/\{p\}/g, "1"); else t = t.replace(/\{p\}/g, v.p);
    return t.replace(/\{q\}/g, encodeURIComponent(v.q || "")).replace(/\{slug\}/g, encodeURIComponent(v.slug || "")).replace(/\{letter\}/g, encodeURIComponent(v.letter || ""));
  };

  // satu permintaan JSON: cuba origin pilihan dulu; TypeError (CORS/rangkaian) atau bukan JSON → origin berikutnya; 429/5xx → ulang
  const inflight = new Map();
  // v60: maks 3 permintaan serentak DENGAN keutamaan. Permintaan yang pengguna tunggu (halaman dibuka) sentiasa
  // mendahului kerja latar (lencana kad, semakan episod, prefetch); kerja latar tak boleh guna slot terakhir.
  function gate(max) {
    let active = 0; const queue = [];
    const pump = () => {
      while (queue.length && active < max) {
        let i = queue.findIndex((q) => !q.flag.bg);
        if (i < 0) { if (active >= max - 1) return; i = 0; }
        active++; queue.splice(i, 1)[0].ok();
      }
    };
    return { enter: (flag) => new Promise((ok) => { queue.push({ flag, ok }); pump(); }), leave: () => { active--; pump(); }, pump };
  }
  const net = gate(3);
  const netSen = gate(6); // v65: senplay punya antrean sendiri — tak menunggu giliran di belakang permintaan Sanka
  const flags = new Map(); // kunci permintaan aktif → { bg }, supaya permintaan latar boleh dinaikkan keutamaannya
  const limitedFetch = async (url, ms, flag, g = net) => {
    await g.enter(flag);
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(ms), referrerPolicy: "no-referrer" }); // hanya header "aman-CORS" → tanpa preflight
      return new Response(await r.text(), { status: r.status, headers: r.headers });
    } finally { g.leave(); }
  };
  function getJson(src, path, opt = {}) {
    const key = src + path;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < CACHE_TTL) return Promise.resolve(hit.v);
    if (inflight.has(key)) {
      const fl = flags.get(key);
      if (fl && fl.bg && !opt.bg) { fl.bg = false; net.pump(); }
      return inflight.get(key);
    }
    const flag = { bg: !!opt.bg };
    flags.set(key, flag);
    const p = (async () => {
      // v52: retry senyap. Pusingan 1 cuba semua laluan; kalau gagal sementara (lambat / 5xx / rangkaian), tunggu lalu ulang
      // dengan had masa lebih panjang. 403 / 429 / 503 TIDAK diulang (boleh buat IP pengguna kena block).
      const rounds = opt.tries === 1 ? 1 : 2, base = opt.timeout || 22000; // v56: lebih panjang daripada had proxy (20s)
      const OL = SEN_SRC.has(src) ? SEN_ORIGINS : ORIGINS, cur = SEN_SRC.has(src) ? senIdx : originIdx;
      const order = OL.map((_, i) => i).sort((a, b) => (a === cur ? -1 : b === cur ? 1 : a - b));
      const skip = new Set();
      let lastErr, blocked = false;
      for (let round = 0; round < rounds; round++) {
        let transient = false;
        for (const oi of order) {
          if (skip.has(oi)) continue;
          const url = OL[oi] + ROOT[src] + path;
          try {
            const res = await limitedFetch(url, base + round * 4000, flag, SEN_SRC.has(src) ? netSen : net);
            if ([403, 429, 503].includes(res.status)) { skip.add(oi); blocked = true; const e = new Error(`API sibuk/diblokir (${res.status}) ${path}`); e.blocked = true; throw e; }
            if (res.status === 404) {
              skip.add(oi);
              const e = new Error(`API 404 ${path}`);
              e.terminal = /json/i.test(res.headers.get("content-type") || ""); // 404 HTML = proxy tak wujud di hos ini → cuba laluan lain
              throw e;
            }
            if (!res.ok) throw new Error(`API ${res.status} ${path}`);
            let json;
            try { json = await res.json(); } catch (_) { skip.add(oi); throw new Error("Bukan JSON dari " + url); }
            if (json && (json.success === false || json.status === "error" || json.error === true)) throw new Error((json && json.message) || "API returned an error");
            cache.set(key, { v: json, t: Date.now() });
            lsSet(key, json);
            if (SEN_SRC.has(src)) senIdx = oi; else setOrigin(oi);
            return json;
          } catch (e) {
            lastErr = e;
            if (e.terminal) throw e;
            if (!skip.has(oi)) transient = true;
          }
        }
        if (!transient || blocked || round === rounds - 1) break;
        await sleep(800 * (round + 1));
      }
      if (blocked && lastErr) lastErr.blocked = true;
      const stale = lsGet(key);
      if (stale) return stale;
      throw lastErr || new Error("API tidak terjangkau");
    })().finally(() => { inflight.delete(key); flags.delete(key); });
    inflight.set(key, p);
    return p;
  }

  // /detail & /episode: maks 2 serentak (anti-spam di sumber)
  const heavy = gate(2);

  // call(src, kind, vars, ok): cuba setiap calon path untuk `kind`; `ok(json)` menilai respons (kosong → calon berikutnya)
  const chosen = {};
  async function call(src, kind, vars = {}, ok = () => true, opt = {}) {
    const cands = PATHS[src][kind];
    const k = src + ":" + kind;
    const order = cands.map((_, i) => i).sort((a, b) => (a === chosen[k] ? -1 : b === chosen[k] ? 1 : a - b));
    let lastErr, lastJson;
    const limited = (kind === "detail" || kind === "episode") && !SEN_SRC.has(src); // v65: senplay tak lewat gerbang heavy(2)
    if (limited) await heavy.enter({ bg: !!opt.bg });
    try {
      for (const ci of order) {
        try {
          const json = await getJson(src, fill(cands[ci], vars), opt);
          lastJson = json;
          if (ok(json)) { chosen[k] = ci; return json; }
          if (limited) cache.delete(src + fill(cands[ci], vars)); // jawapan kosong jangan disimpan — cubaan seterusnya minta semula
        } catch (e) { lastErr = e; }
      }
    } finally { if (limited) heavy.leave(); }
    if (lastJson !== undefined) return lastJson; // respons ada tapi "kosong" (mis. halaman terakhir)
    throw lastErr || new Error("API tidak terjangkau");
  }

  const EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  // ---------- meta ringkas per judul (poster, jumlah episod, genre, sinopsis) yang dipelajari dari /detail ----------
  const META = "dr:meta";
  let metaMap = {};
  try { metaMap = JSON.parse(localStorage.getItem(META)) || {}; } catch (_) {}
  let localData = null;
  const maxEp = (eps) => {
    const n = (eps || []).map((e) => parseFloat((String(e.episode).match(/\d+(\.\d+)?/) || [])[0])).filter(Number.isFinite);
    const m = n.length ? Math.floor(Math.max(...n)) : 0;
    return m > 0 && m <= 3000 ? m : 0;
  };
  function applyMeta(it) {
    const m = metaMap[it.slug];
    if (!m) return it;
    if (!it.image && m.image) it.image = m.image;
    if (!(it.episodes && it.episodes.length) && !it.episodeCount && m.n) it.episodeCount = m.n;
    if (!it.latestEpisode && m.n) it.latestEpisode = String(m.n);
    if (!it.synopsis && m.syn) it.synopsis = m.syn;
    if (!it.status && m.st) it.status = m.st;
    if (!(it.genres && it.genres.length) && m.g && m.g.length) it.genres = m.g;
    return it;
  }
  function saveMeta(slug, live) {
    if (!live) return;
    const m = { image: live.image || "", n: maxEp(live.episodes), g: (live.genres || []).slice(0, 4), syn: String(live.synopsis || "").slice(0, 400), st: String(live.status || "") };
    if (!m.image && !m.n) return; // tak ada yang berguna
    metaMap[slug] = m;
    try { localStorage.setItem(META, JSON.stringify(metaMap)); } catch (_) {}
    const it = localData && localData.items.find((i) => i.slug === slug);
    if (it) applyMeta(it);
  }

  // ---------- data lokal: data/donghua.json (katalog penuh hasil tools/export.js; hanya item bertanda src:"sanka") ----------
  let localP = null;
  function local() {
    if (!localP) {
      localP = fetch(LOCAL_URL, { cache: "no-cache" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((d) => {
          d = d && typeof d === "object" ? d : {};
          const list = Array.isArray(d) ? d : d.items || [];
          // slug lama (sumber Anichin) tidak dikenal API baru → diabaikan sampai workflow dijalankan semula
          // v38: item bertanda noEp (status "Episode N" tapi array episode kosong, hasil tools/export.js) disembunyikan dari semua senarai
          const hidden = new Set(list.filter((i) => i && i.noEp && i.slug).map((i) => i.slug));
          const ok = (i) => i && i.slug && i.title && !i.noEp && (i.src === "sanka" || i.locked) && !JUNK.test(i.title + " " + i.slug);
          return (localData = { tpl: d.episodeSlugTemplate || "", schedule: d.schedule || null, hidden, items: list.filter(ok).map(applyMeta) });
        });
    }
    return localP;
  }
  const JUNK = /shortlink|cara[\s-]+melewati/i; // artikel, bukan donghua
  const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  // kunci judul untuk deduplikasi: tahan beda tanda baca/spasi/aksen, pemisah ribuan ("100.000" = "100,000" = "100 000"),
  // akhiran sub/episode dan tanda kurung ala "(Sub Indo)" — jadi "100.000 Years of Refining Qi" yang muncul dgn slug berbeda tetap satu.
  const titleKey = (t) => String(t || "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/(\d)[.,\s](?=\d{3}\b)/g, "$1")
    .replace(/[\[(][^\])]*\b(sub(title)?|indo(nesia)?|episode|eps?|batch|season|s\d+)\b[^\])]*[\])]/g, " ")
    .replace(/\b(subtitle\s+indonesia|sub\s+indo(nesia)?|sub\s*indo|episode\s+\d+.*|eps?\s*\d+.*)$/g, " ")
    .replace(/\b(season\s*0?1|1st\s+season)\b/g, " ")
    .replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

  // ---------- v38: judul "induk" tanpa episode (disembunyikan) ----------
  // /detail membalas "Episode: 130" tapi array episodenya kosong → kartu itu dead-end. Dicatat di localStorage (kedaluwarsa 3 hari,
  // dihapus otomatis kalau episode muncul lagi) + dari flag noEp di data/donghua.json. Judul Upcoming memang tanpa episode → tidak pernah disembunyikan.
  const EMPTY = "dr:empty", EMPTY_TTL = 3 * 24 * 3600 * 1000;
  let emptyMap = {};
  const hintEp = {};
  try { emptyMap = JSON.parse(localStorage.getItem(EMPTY)) || {}; } catch (_) {}
  const saveEmpty = () => { try { localStorage.setItem(EMPTY, JSON.stringify(emptyMap)); } catch (_) {} };
  const isEmptySlug = (slug) => {
    const t = emptyMap[slug];
    if (t && Date.now() - t > EMPTY_TTL) { delete emptyMap[slug]; saveEmpty(); }
    return !!emptyMap[slug] || !!(localData && localData.hidden && localData.hidden.has(slug));
  };
  // n = jumlah episode terbaca dari /detail; claimed = jumlah yang diklaim judul itu ("Episode: 130")
  function noteEps(slug, n, claimed, status) {
    if (n > 0) { if (emptyMap[slug]) { delete emptyMap[slug]; saveEmpty(); } return; }
    if (!(claimed > 0) || /upcoming|akan/i.test(status || "")) return;
    emptyMap[slug] = Date.now(); saveEmpty();
  }

  // ---------- v38: urutan season ----------
  // "Judul", "Judul Season 2", "Judul 3rd Season", "Judul S4" → satu kelompok; kelompok ditaruh di posisi kemunculan pertama
  // dan diurutkan Season 1 → 2 → 3… (judul tanpa tanda season = Season 1). Judul lain tidak bergeser.
  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
  const SEASON_RES = [
    /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i,
    /\bseason\s*(\d{1,2}|[ivx]{1,4})\b/i,
    /(?:^|[\s(\[])s(\d{1,2})(?=$|[\s)\]:,\-])/i,
  ];
  function seasonInfo(title) {
    let t = String(title || ""), n = 1;
    for (const re of SEASON_RES) {
      const m = t.match(re);
      if (m) { const v = String(m[1]).toLowerCase(); n = ROMAN[v] || parseInt(v, 10) || 1; t = t.replace(re, " "); break; }
    }
    return { base: titleKey(t), n };
  }
  function seasonOrder(list) {
    if (!list || list.length < 2) return list;
    const info = list.map((x) => seasonInfo(x.title));
    const keyOf = (i) => info[i].base || "#" + i;
    const groups = new Map();
    list.forEach((_, i) => { const k = keyOf(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    const out = [], placed = new Set();
    list.forEach((x, i) => {
      const k = keyOf(i);
      if (placed.has(k)) return;
      placed.add(k);
      const idx = groups.get(k);
      if (idx.length === 1) { out.push(x); return; }
      idx.slice().sort((a, b) => (info[a].n - info[b].n) || (a - b)).forEach((j) => out.push(list[j]));
    });
    return out;
  }
  const gather = (ps, grace) => new Promise((resolve) => {
    const out = []; let pending = ps.length, timer = null, done = false;
    const fin = () => { if (done) return; done = true; clearTimeout(timer); resolve([...new Set(out)]); };
    if (!pending) return fin();
    ps.forEach((p) => p.then((u) => { if (u && u.length) { out.push(...u); if (!timer) timer = setTimeout(fin, grace); } }).catch(() => {}).finally(() => { if (--pending === 0) fin(); }));
  });
  const senMemo = new Map(); // v65: "penyedia|slug" → { t, p, empty }
  const PAGE = 20;
  // v54: lengkapkan senarai episod (lubang 1…N dijana dari pola slug; ditanda synth)
  const complete = (o) => { if (o && Array.isArray(o.episodes) && o.episodes.length) { try { o.episodes = Sanka.fillEpisodeGaps(o.episodes, o.totalEpisodes); } catch (_) {} } return o; };
  const pick = (o, ...keys) => { for (const k of keys) if (o && o[k] != null && o[k] !== "") return o[k]; return ""; };

  // item lokal → bentuk UI
  const item = (i) => ({
    ...i,
    slug: String(pick(i, "slug", "id")),
    title: String(pick(i, "title", "name") || "Tanpa Judul"),
    image: pick(i, "poster", "image", "thumbnail", "cover"),
    latestEpisode: pick(i, "latestEpisode", "latest_episode", "episode"),
    status: String(pick(i, "status")),
    type: String(pick(i, "type")),
    rating: pick(i, "rating", "score"),
  });
  const genreName = (g) => (typeof g === "string" ? g : (g && (g.name || g.title)) || "");
  // item live (sudah dinormalkan Sanka) → bentuk UI; Anime diberi awalan slug + jenis "Anime"
  const live = (it, src) => {
    const o = applyMeta({ ...it });
    if (o.slug && parseFloat(o.latestEpisode) > 0) hintEp[(PFX[src] || "") + o.slug] = o.latestEpisode; // klaim "Episode N" dari senarai (untuk deteksi array kosong)
    if (src === "anime") { o.format = o.type; o.slug = AP + o.slug; o.type = "Anime"; o.src = "anime"; }
    else if (src === "kuindo") { o.format = o.type; o.slug = KP + o.slug; o.type = "Anime"; o.src = "kuindo"; }
    else if (src === "donghub") { o.slug = HP + o.slug; o.src = "donghub"; if (!o.type) o.type = "Donghua"; }
    else if (SEN_SRC.has(src)) { o.slug = PFX[src] + o.slug; o.src = src; if (!o.type) o.type = ANIME_SEN.has(src) ? "Anime" : "Donghua"; } // v64/v67
    return o;
  };
  // buang judul kembar (slug beda, judul sama setelah dinormalkan); pilih yang paling lengkap: poster, lalu episode terbaru
  // satu slug = satu item; judul sama (titleKey) = satu item. Pemenang: poster ada > episode terbaru lebih besar > yang pertama.
  // Posisi item tetap di tempat kemunculan pertama supaya urutan senarai tidak berubah.
  const dedupe = (list) => {
    const byKey = new Map(), bySlug = new Map(), out = [];
    const score = (x) => (x.image ? 1000 : 0) + (parseFloat(x.latestEpisode) || 0);
    (list || []).forEach((x) => {
      if (!x || isEmptySlug(x.slug)) return; // v38: entri tanpa episode disembunyikan
      const k = titleKey(x.title) || x.slug, i = byKey.has(k) ? byKey.get(k) : bySlug.get(x.slug);
      if (i === undefined) { byKey.set(k, out.length); bySlug.set(x.slug, out.length); out.push(x); }
      else { if (score(x) > score(out[i])) out[i] = x; byKey.set(k, i); bySlug.set(x.slug, i); }
    });
    return seasonOrder(out); // v38: Season 1 → 2 → 3…
  };
  // buang dari `list` semua judul yang sudah ada di `seen` (Set kunci judul); `seen` ikut diisi. Dipakai beranda antar-rel.
  const exclude = (list, seen) => {
    const out = [];
    dedupe(list).forEach((x) => { const k = titleKey(x.title) || x.slug; if (!seen.has(k)) { seen.add(k); out.push(x); } });
    return out;
  };
  const clean = (list) => dedupe(list.filter((i) => i.slug && i.title && !JUNK.test(i.title + " " + i.slug)));
  // halaman 1 setiap senarai diingat (slug pertama + semua slug) → calon path yang mengabaikan nomor halaman (balik ke halaman 1) dikesan & dilewati
  const page1 = new Map();
  const sigOf = (rows) => rows.map((x) => x.slug).join("|");
  const liveList = async (src, kind, vars, all = false, opt = {}) => {
    const k = src + ":" + kind + ":" + (vars.slug || "");
    const repeats = (rows) => { const f = page1.get(k); return vars.p > 1 && !!f && rows.length > 0 && (sigOf(rows) === f.sig || rows.every((x) => f.slugs.has(x.slug))); };
    const json = await call(src, kind, vars, (j) => { const rows = Sanka.normList(j, all); return vars.p > 1 ? !repeats(rows) : rows.length > 0; }, opt); // p>1: balasan kosong = akhir senarai (jangan coba calon lain, bisa salah path); mengulang hal.1 = calon ini tak paham nomor halaman
    const rows = Sanka.normList(json, all);
    if (!(vars.p > 1)) { if (rows.length) page1.set(k, { sig: sigOf(rows), slugs: new Set(rows.map((x) => x.slug)) }); }
    else if (repeats(rows)) rows.length = 0; // semua calon mengulang halaman 1 → sudah habis
    const out = clean(rows).map((x) => live(x, src));
    // v42: API Anime tak hantar medan status → tab "Anime" (ongoing) = ONGOING, "Anime Tamat" (completed) = COMPLETED, supaya lencana sekata dengan Donghua
    if (kind === "ongoing" || kind === "completed") out.forEach((x) => { if (!x.status) x.status = kind === "completed" ? "Completed" : "Ongoing"; });
    const info = Sanka.pageInfo(json);
    Object.defineProperty(out, "hasNext", { value: rows.length === 0 ? false : info.hasNext, enumerable: false }); // true | false | null (tak diketahui)
    return out;
  };

  // episode dari data lokal: daftar eksplisit (manual), atau dibuat dari episodeCount + templat slug (kalau templat diisi)
  function localEpisodes(it, L) {
    if (Array.isArray(it.episodes) && it.episodes.length) {
      return it.episodes.map((e) => (typeof e === "object" ? e : { episode: e })).map((e) => ({
        ...e,
        slug: e.slug || (L.tpl ? L.tpl.replace("{slug}", it.slug).replace("{n}", e.episode) : ""),
      })).filter((e) => e.slug);
    }
    if (!L.tpl) return [];
    const n = parseInt(it.episodeCount || it.latestEpisode, 10);
    if (!n || n > 3000) return [];
    return Array.from({ length: n }, (_, k) => ({ episode: k + 1, slug: L.tpl.replace("{slug}", it.slug).replace("{n}", k + 1) }));
  }
  const slugPrefixMatch = (epSlug, L) => L.items.filter((i) => epSlug.startsWith(i.slug + "-")).sort((x, y) => y.slug.length - x.slug.length)[0];
  const stripEp = (s) => String(s).replace(/-?(?:episode|eps?)-\d+.*$/i, "").replace(/-+$/, "");

  let genresP = null;
  const probed = new Set();
  const FALLBACK_GENRES = "action,adventure,comedy,demons,drama,ecchi,fantasy,game,harem,historical,horror,josei,magic,martial-arts,mecha,military,music,mystery,parody,police,psychological,romance,samurai,school,sci-fi,seinen,shoujo,shounen,slice-of-life,sports,space,super-power,supernatural,thriller,vampire"
    .split(",").map((slug) => ({ slug, name: slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") }));
  const DONE_RE = /complet|tamat|finish/i;
  const slice = (a, p) => a.slice((p - 1) * PAGE, p * PAGE);
  const LIVE_KIND = { latest: "latest", ongoing: "ongoing", completed: "completed" };

  async function listAny(category, p) {
    // ---- Anime (sumber kedua) ----
    // v68: Sanka Anime (Oploverz/Animekuindo) DIBUANG — semua senarai Anime kini dari senplay (Otakudesu → Animasu → Winbu)
    const firstOf = async (steps) => {
      let lastErr = null;
      for (const [src, kind, extra] of steps) {
        try { const r = await liveList(src, kind, { p, ...(extra || {}) }, true); if (r.length || p > 1) return r; } catch (e) { lastErr = e; if (p > 1) throw e; }
      }
      if (lastErr) throw lastErr;
      return [];
    };
    if (category === "anime") return firstOf([["otakudesu", "ongoing"], ["animasu", "ongoing"], ["winbu", "latest"]]);
    if (category === "anime-completed") return firstOf([["otakudesu", "completed"], ["animasu", "completed"]]);
    if (category === "anime-latest" || category === "anime-list") return firstOf([["otakudesu", "latest"], ["animasu", "latest"], ["winbu", "latest"]]);
    if (category.startsWith("anime-genre:")) { const g = category.slice(12); return firstOf([["otakudesu", "genre", { slug: g }], ["animasu", "genre", { slug: g }]]); }
    if (category === "kuindo-latest") return firstOf([["animasu", "latest"], ["otakudesu", "latest"], ["winbu", "latest"]]);
    if (category === "kuindo-popular") return firstOf([["winbu", "popular"], ["otakudesu", "ongoing"]]);
    if (category === "kuindo-movie") return firstOf([["animasu", "movie"], ["winbu", "movie"]]);

    // ---- v64: Donghive / AnimeXin (senplay) ----
    const sm = category.match(/^(dhv|axn|otk|asu|wnb)-(latest|popular|ongoing|completed|upcoming|movie)$/);
    if (sm) return liveList({ dhv: "dhive", axn: "axin", otk: "otakudesu", asu: "animasu", wnb: "winbu" }[sm[1]], sm[2], { p }, true);
    // ---- Donghub (sumber Donghua tambahan) ----
    if (category === "hub-latest") return liveList("donghub", "latest", { p }, true);
    if (category === "hub-popular") return liveList("donghub", "popular", { p }, true);
    if (category === "hub-movie") return liveList("donghub", "movie", { p }, true);
    if (category.startsWith("hub-genre:")) return liveList("donghub", "genre", { slug: category.slice(10), p }, true);

    const L = await local();
    const fromLocal = (cat) => {
      if (cat === "movie") return slice(L.items.filter((i) => /movie|film/i.test(i.type || "")), p);
      if (cat === "completed") return slice(L.items.filter((i) => DONE_RE.test(i.status || "")), p);
      if (cat === "ongoing") return slice(L.items.filter((i) => /ongoing/i.test(i.status || "")), p);
      if (cat === "upcoming") return slice(L.items.filter((i) => /upcoming/i.test(i.status || "")), p);
      if (cat.startsWith("az:")) {
        const l = cat.slice(3).toUpperCase();
        return slice(L.items.filter((i) => (l === "#" || l === "0-9" ? /^[^a-z]/i : new RegExp("^" + l, "i")).test(String(i.title).trim())).sort((a, b) => a.title.localeCompare(b.title)), p);
      }
      return slice(L.items, p);
    };
    // Movie & Akan Tayang: tiada endpoint khusus → hanya katalog lokal (dari export)
    if (category === "movie") { // v46: Donghub /movie (live) dulu, katalog lokal sebagai cadangan
      try { const hubMovies = await liveList("donghub", "movie", { p }, true); if (hubMovies.length) return hubMovies; } catch (_) {}
      return dedupe(fromLocal(category).map(item));
    }
    if (category === "upcoming") return dedupe(fromLocal(category).map(item));
    let res = [];
    try {
      if (category.startsWith("az:")) res = await liveList("donghua", "az", { letter: category.slice(3), p });
      else res = await liveList("donghua", LIVE_KIND[category] || "latest", { p });
    } catch (e) { if (!fromLocal(category).length && category !== "latest") throw e; }
    if (!res.length && category === "latest") { try { res = await liveList("donghub", "latest", { p }, true); } catch (_) {} } // v46: /donghua gagal → Donghub
    return res.length ? res : dedupe(fromLocal(category).map(item));
  }

  return {
    // category: "latest" | "ongoing" | "completed" | "movie" | "upcoming" | "az:A" | "anime" | "anime-completed" | "anime-latest"
    list(category = "latest", p = 1) { return listAny(category, p || 1); },
    async popular() {
      try { const hp = await liveList("donghub", "popular", { p: 1 }, true); if (hp.length) return hp.slice(0, PAGE); } catch (_) {} // v46: Donghub /popular
      const L = await local();
      const pop = L.items.filter((i) => i.popular).sort((x, y) => (+x.popular || 999) - (+y.popular || 999));
      if (pop.length) return dedupe(pop.map(item));
      return (await listAny("ongoing", 1)).slice(0, PAGE); // SankaVollerei tiada /popular
    },
    // Donghua (live + katalog lokal) lalu Anime
    async search(text) {
      const L = await local();
      const n = norm(text);
      const loc = n ? L.items.filter((i) => norm(i.title).includes(n) || norm(i.slug).includes(n)).map(item) : [];
      const t = { timeout: 8000, tries: 1 };
      const senSearch = (src) => Promise.race([
        call(src, "search", { q: text }, (j) => Sanka.normList(j).length > 0, { timeout: 3500, tries: 1 }).then((j) => clean(Sanka.normList(j)).map((x) => live(x, src))).catch(() => []),
        sleep(3500).then(() => []), // v65: lambat/parameter salah → abaikan, hasil sumber lain tetap keluar tepat masa
      ]);
      const [dl, al, kl, hv, ax, ot, as_, wb] = await Promise.all([
        call("donghua", "search", { q: text }, () => true, t).then((j) => clean(Sanka.normList(j)).map((x) => live(x, "donghua"))).catch(() => []),
        Promise.resolve([]), // v68: Oploverz dibuang
        Promise.resolve([]), // v68: Animekuindo dibuang
        senSearch("dhive"), senSearch("axin"), senSearch("otakudesu"), senSearch("animasu"), senSearch("winbu"),
      ]);
      const seen = new Set(), out = [];
      [...dl, ...loc, ...al, ...kl].forEach((x) => { if (!seen.has(x.slug)) { seen.add(x.slug); out.push(x); } });
      // v64: hasil senplay hanya ditambah untuk judul yang belum ada dari sumber lain (tidak menggantikan yang sudah jalan)
      const have = new Set(out.map((x) => titleKey(x.title)));
      [...hv, ...ax, ...ot, ...as_, ...wb].forEach((x) => { const k = titleKey(x.title); if (!seen.has(x.slug) && !have.has(k)) { seen.add(x.slug); have.add(k); out.push(x); } });
      return dedupe(out);
    },
    async detail(slug, opt = {}) {
      if (isAnime(slug) && !isSen(slug)) { const e = new Error("Sumber anime lama (Oploverz/Animekuindo) sudah dibuang. Cari judulnya lagi dari Cari/Jelajah."); e.terminal = true; throw e; } // v68
      if (isAnime(slug) || isHub(slug) || isSen(slug)) { // anime~ / kuindo~ / hub~ / dhv~ / axn~
        const xs = srcOf(slug), xp = PFX[xs];
        const json = await call(xs, "detail", { slug: rawSlug(slug) }, (j) => !!Sanka.normDetail(j).title, opt);
        const d = Sanka.normDetail(json);
        if (!d.title) throw new Error("Judul tidak ditemukan");
        const o = { ...d, slug, type: xs === "anime" || xs === "kuindo" ? "Anime" : (d.type || "Donghua"), src: xs, episodes: d.episodes.map((e) => ({ ...e, slug: xp + e.slug })) };
        complete(o);
        saveMeta(slug, o);
        noteEps(slug, d.episodes.length, parseFloat(d.totalEpisodes) || 0, d.status);
        return applyMeta(o);
      }
      const L = await local();
      const it = L.items.find((i) => i.slug === slug);
      let lv = null;
      if (!it || !(it.episodes && it.episodes.length)) {
        const tryGet = async (s) => {
          const raw = await call("donghua", "detail", { slug: s }, (j) => !!Sanka.normDetail(j).title, opt);
          const d = Sanka.normDetail(raw); if (!d.title) throw new Error("kosong");
          if (!d.episodes.length) { // diagnosa: tempel keluaran ini kalau tombol "Belum ada episode" muncul padahal judulnya punya episode
            const keys = (o, dep = 0) => (o && typeof o === "object" && dep < 3 ? Object.fromEntries(Object.keys(o).slice(0, 25).map((k) => [k, Array.isArray(o[k]) ? `array(${o[k].length})` : typeof o[k] === "object" ? keys(o[k], dep + 1) : typeof o[k]])) : typeof o);
            console.warn("[DongRun] /detail/" + s + " tanpa episode. Struktur:", JSON.stringify(keys(raw)));
          }
          return d;
        };
        let direct = false;
        try { lv = await tryGet(slug); direct = true; }
        catch (e1) { console.warn("[DongRun] /detail/" + slug + " gagal:", e1 && e1.message); const alt = stripEp(slug); if (alt && alt !== slug) { try { lv = await tryGet(alt); } catch (_) {} } } // slug episode dibuka sebagai judul
        if (lv) { lv.slug = lv.slug || slug; saveMeta(slug, lv); }
        // v38: judul yang mengklaim "Episode N" tapi array episodenya kosong → ditandai & disembunyikan dari senarai berikutnya
        if (lv && direct && !(it && localEpisodes(it, L).length)) noteEps(slug, lv.episodes.length, parseFloat((it && it.latestEpisode) || hintEp[slug] || lv.latestEpisode || lv.totalEpisodes) || 0, lv.status || (it && it.status));
      }
      if (!it && !lv) throw new Error("Judul tidak ditemukan");
      if (!it) return applyMeta(complete(lv));
      const base = item(it);
      const eps = it.episodes && it.episodes.length ? localEpisodes(it, L) : (lv && lv.episodes.length ? lv.episodes : localEpisodes(it, L));
      const out = {
        ...(lv || {}), ...it, ...base,
        synopsis: String(it.synopsis || (lv && lv.synopsis) || ""),
        genres: (it.genres && it.genres.length ? it.genres : (lv && lv.genres) || []).map(genreName).filter(Boolean),
        episodes: eps.map((e) => ({ slug: String(e.slug), episode: e.episode, date: e.date || "", title: e.title || "" })),
        totalEpisodes: it.episodeCount || (lv && lv.totalEpisodes) || eps.length,
      };
      // data lokal yang kosong tidak boleh menimpa data live (poster, episode terbaru, dll.)
      if (lv) {
        out.image = (lv.image) || base.image || "";
        out.latestEpisode = base.latestEpisode || lv.latestEpisode || (eps.length ? String(maxEp(eps) || "") : "");
        out.status = lv.status || base.status || "";
        out.type = base.type || lv.type || "";
        out.rating = base.rating || lv.rating || "";
      }
      return complete(out);
    },
    // isi poster/jumlah episod judul yang belum punya, pelan-pelan di latar
    async prefetchMeta(max = 6) {
      const L = await local();
      const todo = L.items.filter((i) => !i.image && !metaMap[i.slug]).slice(0, max);
      let done = 0;
      for (const it of todo) {
        try { await this.detail(it.slug, { bg: true }); done++; } catch (_) {}
        await sleep(1500);
      }
      return done;
    },
    // v38: cek pelan-pelan (1.5 dtk/judul) judul di layar yang belum pernah dicek /detail-nya; kembalikan slug yang ternyata tanpa episode
    async probe(list, max = 6) {
      const todo = (list || []).filter((x) => x && x.slug && !isAnime(x.slug) && !isSen(x.slug) && parseFloat(x.latestEpisode) > 0 && !/upcoming/i.test(x.status || "")
        && !metaMap[x.slug] && !emptyMap[x.slug] && !probed.has(x.slug)).slice(0, max);
      const gone = [];
      for (const x of todo) {
        probed.add(x.slug);
        try { await this.detail(x.slug, { bg: true }); } catch (_) {}
        if (isEmptySlug(x.slug)) gone.push(x.slug);
        await sleep(1500);
      }
      return gone;
    },
    isHidden: isEmptySlug,
    seasonOrder,
    // senarai genre Anime (live /genre; kalau gagal → senarai bawaan). Hasil: [{slug, name}]
    async animeGenres() {
      if (genresP) return genresP;
      genresP = (async () => {
        try {
          let json; try { json = await call("otakudesu", "genres", {}, (j) => Sanka.normList(j).length > 2, { timeout: 8000, tries: 1 }); } catch (_) { json = await call("animasu", "genres", {}, (j) => Sanka.normList(j).length > 2, { timeout: 8000, tries: 1 }); } // v68
          const seen = new Set(), list = Sanka.normList(json).map((x) => ({ slug: x.slug, name: x.title })).filter((g) => g.slug && !seen.has(g.slug) && seen.add(g.slug));
          if (list.length > 2) return list;
        } catch (_) {}
        return FALLBACK_GENRES;
      })();
      return genresP;
    },
    metaOf: (slug) => metaMap[slug] || null,
    dedupe, exclude, titleKey,
    isAnime, isHub, isSen,
    hubGenres: () => FALLBACK_GENRES,

    // v55: episod sama di sumber satu lagi → server tambahan. Gagal = senarai kosong.
    async extraServers(slug, title, epNo) {
      const from = srcOf(slug);
      // v64: fail langsung hasil resolver senplay dulu (jadi Server 1), lalu sumber kembar lama
      const [sen, old] = await Promise.all([this.senServers(slug, title, epNo).catch(() => []), this.twinServers(slug, title, epNo).catch(() => [])]);
      return [...new Set([...sen, ...old])];
    },

    // v64: fail langsung dari /episode/:slug/stream (Donghive / AnimeXin). Slug dari sumber itu sendiri → terus; sumber lain → cari judul+episod yang sama.
    async senServers(slug, title, epNo) {
      const from = srcOf(slug);
      const o = { timeout: 9000, tries: 1 };
      // memo 5 minit (kosong 1 minit) supaya panggilan berulang untuk episod sama tidak mengulang kerja
      const streamsOf = (to, s) => {
        const k = to + "|" + s, hit = senMemo.get(k);
        if (hit && Date.now() - hit.t < (hit.empty ? 60000 : 300000)) return hit.p;
        const p = (async () => {
          let urls = [];
          try { urls = Sanka.normWatch(await call(to, "stream", { slug: s }, () => true, o)).streams; } catch (_) {}
          if (!urls.length) { try { urls = Sanka.normWatch(await call(to, "episode", { slug: s }, () => true, o)).streams.filter((u) => Sanka.isDirect(u)); } catch (_) {} } // /episode: hanya fail langsung
          return urls;
        })();
        const rec = { t: Date.now(), p, empty: false };
        senMemo.set(k, rec);
        p.then((u) => { rec.empty = !u.length; }).catch(() => { rec.empty = true; });
        return p;
      };
      if (SEN_SRC.has(from)) return streamsOf(from, rawSlug(slug));
      const isAni = from === "anime" || from === "kuindo";
      if (!isAni && from !== "donghua" && from !== "donghub") return [];
      const TO = isAni ? ["otakudesu", "animasu", "winbu"] : ["dhive", "axin"]; // v67: anime → 3 penyedia anime senplay
      // (a) slug episod sama di kedua penyedia — satu panggilan, tanpa cari dulu
      const bySlug = TO.map((to) => streamsOf(to, rawSlug(slug)).catch(() => []));
      // (b) cari tajuk → detail → episod yang sama → /stream (serentak dengan (a))
      let byTitle = [];
      if (title && parseFloat(epNo) > 0) {
        const bare = (t) => String(t || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\b(subtitle indonesia|sub indo|subindo|batch)\b/gi, " ");
        const key = (t) => { const si = seasonInfo(t); return titleKey(bare(t).replace(/\b(season\s*\d+|\d+(st|nd|rd|th)\s+season|s\d+)\b/gi, " ")) + ":" + si.n; };
        const want = key(title), q = bare(title).replace(/\b(season\s*\d+)\b/gi, " ").replace(/\s+/g, " ").trim();
        const n = parseFloat(epNo);
        const one = async (to) => {
          const res = Sanka.normList(await call(to, "search", { q }, (j) => Sanka.normList(j).length > 0, o));
          const found = res.find((x) => key(x.title) === want);
          if (!found) return [];
          const d = Sanka.normDetail(await call(to, "detail", { slug: found.slug }, (j) => !!Sanka.normDetail(j).title, o));
          const ep = d.episodes.find((e) => parseFloat(e.episode) === n) || d.episodes.find((e) => new RegExp("(^|[^0-9])" + n + "([^0-9]|$)").test(String(e.slug || "")));
          return ep ? streamsOf(to, ep.slug) : [];
        };
        byTitle = TO.map((to) => one(to).catch(() => []));
      }
      // v65: jangan tunggu penyedia yang lambat — kembali sebaik yang pertama dapat fail, beri 1.5s untuk yang lain menyusul
      return gather([...bySlug, ...byTitle], 1500);
    },

    async twinServers(slug, title, epNo) {
      const from = srcOf(slug);
      if (from !== "donghua" && from !== "donghub") return [];
      const to = from === "donghua" ? "donghub" : "donghua";
      const streams = async (s) => Sanka.normWatch(await call(to, "episode", { slug: s }, () => true, { timeout: 8000, tries: 1 })).streams;
      try { const x = await streams(rawSlug(slug)); if (x.length) return x; } catch (_) {}
      try {
        const key = titleKey(title);
        const res = Sanka.normList(await call(to, "search", { q: title }, () => true, { timeout: 8000, tries: 1 }));
        // v61: padanan tepat dahulu; kalau tiada, terima tajuk yang mengandungi/terkandung (mis. "(Wan Jie Zhizun)" / "Sub Indo") dengan musim sama
        const sn = (t) => seasonInfo(t).n;
        const found = res.find((x) => titleKey(x.title) === key) || res.find((x) => { const k = titleKey(x.title); return k && key && (k.includes(key) || key.includes(k)) && sn(x.title) === sn(title); });
        if (!found) return [];
        const d = Sanka.normDetail(await call(to, "detail", { slug: found.slug }, () => true, { timeout: 8000, tries: 1 }));
        const ep = d.episodes.find((e) => parseFloat(e.episode) === parseFloat(epNo)) || d.episodes.find((e) => new RegExp("(^|[^0-9])" + parseFloat(epNo) + "([^0-9]|$)").test(String(e.slug || "")));
        return ep ? await streams(ep.slug) : [];
      } catch (_) { return []; }
    },

    // v60: senarai episod NYATA daripada sumber kembar (Anichin ↔ Donghub) untuk ganti episod pudar (dijana).
    // Hanya tajuk yang sama DAN musim yang sama diterima, supaya nombor episod tidak bercampur.
    async twinEpisodes(slug, title) {
      const from = srcOf(slug);
      if ((from !== "donghua" && from !== "donghub") || !title) return [];
      const to = from === "donghua" ? "donghub" : "donghua";
      const o = { timeout: 9000, tries: 1, bg: true };
      const bare = (t) => String(t || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ");
      const key = (t) => { const s = seasonInfo(t); return titleKey(bare(t).replace(/\b(season\s*\d+|\d+(st|nd|rd|th)\s+season|s\d+)\b/gi, " ")) + ":" + s.n; };
      const want = key(title);
      const load = async (s) => {
        const d = Sanka.normDetail(await call(to, "detail", { slug: s }, (j) => !!Sanka.normDetail(j).title, o));
        return key(d.title) === want ? d.episodes.map((e) => ({ ...e, slug: PFX[to] + e.slug })) : [];
      };
      try { const x = await load(rawSlug(slug)); if (x.length) return x; } catch (_) {}
      try {
        const q = bare(title).replace(/\b(subtitle indonesia|sub indo|season\s*\d+)\b/gi, " ").replace(/\s+/g, " ").trim();
        const found = Sanka.normList(await call(to, "search", { q }, () => true, o)).find((x) => key(x.title) === want);
        return found && found.slug !== rawSlug(slug) ? await load(found.slug) : [];
      } catch (_) { return []; }
    },

    // v60: "Rekomendasi Serupa" — ikut genre pertama/kedua; kalau kosong → senarai sedang tayang
    async similar(slug, title, genres) {
      const anime = isAnime(slug);
      const o = { timeout: 9000, tries: 1, bg: true };
      const self = titleKey(title), seen = new Set([self]), out = [];
      const take = (list) => list.forEach((x) => { const k = titleKey(x.title) || x.slug; if (x.slug !== slug && !seen.has(k)) { seen.add(k); out.push(x); } });
      const gs = (genres || []).map((g) => String(g).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")).filter(Boolean).slice(0, 2);
      for (const g of gs) {
        if (out.length >= 8) break;
        try { take(await liveList(anime ? "otakudesu" : "donghub", "genre", { slug: g, p: 1 }, true, o)); } catch (_) {}
      }
      if (out.length < 6) { try { take(await listAny(anime ? "anime" : "ongoing", 1)); } catch (_) {} }
      return out.slice(0, 12);
    },

    async episode(slug) {
      const src = srcOf(slug), s = rawSlug(slug), anime = src !== "donghua", pre = PFX[src]; // "anime" di sini = sumber luar (Oploverz/Donghub): tak dicocokkan ke katalog lokal
      const L = await local();
      if (!anime) { // video diisi manual di data lokal (episodes[].streams / .url)?
        for (const it of L.items) {
          const e = (it.episodes && it.episodes.length ? localEpisodes(it, L) : []).find((x) => x.slug === slug);
          const urls = e && [].concat(e.streams || [], e.stream || [], e.url || [], e.servers || []).filter(Boolean);
          if (urls && urls.length) return { title: it.title, episode: e.episode, slug, series: { slug: it.slug, title: it.title }, stream: { url: urls[0] }, servers: urls.slice(1).map((url) => ({ url })), downloads: [] };
        }
      }
      let w, lastE;
      const donghuaSrc = src === "donghua" || src === "donghub" || src === "anime" || src === "kuindo"; // v67: anime pun
      const senEarly = donghuaSrc ? this.senServers(slug, "", "").catch(() => []) : null; // v65: mula serentak dengan permintaan episod utama (slug sama)
      let senDirect = []; // v64: Donghive/AnimeXin → fail langsung dari resolver (/episode/:slug/stream) jadi Server 1
      if (SEN_SRC.has(src)) { try { senDirect = Sanka.normWatch(await call(src, "stream", { slug: s }, () => true, { timeout: 14000, tries: 1 })).streams; } catch (_) {} }
      const hasVideo = (j) => Sanka.normWatch(j).streams.length > 0;
      // v59: sehingga 3 percubaan (jeda 1.2s / 2.5s); 404 sebenar & sekatan (403/429/503) tidak diulang
      // v67: resolver senplay (cari tajuk → episod → /stream) dimulakan SERENTAK sebaik percubaan pertama sumber utama kosong — tak menunggu 3 ulangan (±3.7s)
      const gEp0 = (/(?:episode|eps?)[-_ ]?(\d+(?:\.\d+)?)/i.exec(s) || [])[1] || "", gTitle0 = stripEp(s).replace(/-sub(?:title)?-indo.*$/i, "").replace(/-+/g, " ").trim();
      let senTitleP = null, senHit = false;
      const kick = () => {
        if (!donghuaSrc || senTitleP) return;
        senTitleP = this.senServers(slug, (w && w.title) || gTitle0, (w && w.episode) || gEp0).catch(() => []);
        senTitleP.then((u) => { if (u.some((x) => Sanka.isDirect(x))) senHit = true; });
      };
      const legacy = src === "anime" || src === "kuindo"; // v68: slug lama → langsung senplay, jangan panggil Sanka
      if (legacy) kick();
      for (let a = 0; a < 3 && !legacy && !(w && w.streams.length) && !senDirect.length && !senHit; a++) {
        if (a) { await sleep(a === 1 ? 1200 : 2500); if (senHit) break; }
        try { w = Sanka.normWatch(await call(src, "episode", { slug: s }, hasVideo)); lastE = null; }
        catch (e) { lastE = e; if (e && (e.terminal || e.blocked)) { kick(); break; } }
        if (!(w && w.streams.length)) kick();
      }
      // v65: donghua tanpa fail langsung dari sumber utama → tunggu resolver senplay (maks 5s) supaya Server 1 terus ArtPlayer
      if (donghuaSrc && !senDirect.length && !(w && w.streams.some((u) => Sanka.isDirect(u)))) {
        kick();
        const got = await Promise.race([senTitleP, sleep(5000).then(() => [])]);
        senDirect = [...new Set([...senDirect, ...got.filter((u) => Sanka.isDirect(u))])];
      }
      if (senDirect.length) w = { ...(w || { title: "", episode: "", slug: s, series: null, downloads: [] }), streams: [...new Set([...senDirect, ...(w ? w.streams : [])])] };
      // v59: masih tiada video → cuba sumber kembar (Anichin ↔ Donghub) sebelum mengalah
      if (!w || !w.streams.length) {
        try { const gEp = (/(?:episode|eps?)[-_ ]?(\d+(?:\.\d+)?)/i.exec(s) || [])[1] || "", gTitle = stripEp(s).replace(/-sub(?:title)?-indo.*$/i, "").replace(/-+/g, " ").trim(); // v67: sumber utama kosong → tebak dari slug
        const more = await this.extraServers(slug, (w && w.title) || gTitle, (w && w.episode) || gEp); if (more.length) w = { ...(w || { title: "", episode: "", slug: s, series: null, downloads: [] }), streams: more }; } catch (_) {}
      }
      if (!w) { const err = new Error(lastE && lastE.terminal ? "Episode ini belum tersedia di sumber." : "Server video sedang sibuk. Coba lagi sebentar lagi."); err.blocked = lastE && lastE.blocked; err.terminal = lastE && lastE.terminal; throw err; }
      let series = w.series && w.series.slug ? { slug: pre + w.series.slug, title: w.series.title } : null;
      if (!series) {
        const m = !anime && slugPrefixMatch(s, L);
        const guess = stripEp(s);
        if (m) series = { slug: m.slug, title: m.title };
        else if (guess && guess !== s) series = { slug: pre + guess, title: "" }; // tebakan; viewWatch menelan ralat kalau salah
      }
      return {
        title: w.title, episode: w.episode, slug, series,
        stream: { url: w.streams[0] }, servers: w.streams.slice(1).map((url) => ({ url })),
        downloads: w.downloads,
      };
    },

    // Jadwal: terus dari /schedule (Donghua); hari kosong dilengkapi dari jadwal lokal kalau ada
    async schedule(src = "donghua") {
      const L = await local();
      const isA = src === "anime";
      const out = {};
      EN.forEach((k) => (out[k] = []));
      let lv = null;
      const aSrc = isA ? "animasu" : src; // v68: jadual Anime dari Animasu (Oploverz dibuang)
      let from = aSrc;
      try { lv = Sanka.normSchedule(await call(aSrc, "schedule", {}, () => true, { timeout: 8000, tries: 1 })); } catch (_) {}
      if (!lv && (src === "donghua" || src === "anime")) { const fb = src === "donghua" ? "donghub" : "winbu"; try { lv = Sanka.normSchedule(await call(fb, "schedule", {}, () => true, { timeout: 8000, tries: 1 })); from = fb; } catch (_) {} } // v46/v47
      if (!lv) Object.defineProperty(out, "liveFailed", { value: true, enumerable: false });
      if (lv) EN.forEach((k) => {
        const seen = new Set();
        out[k] = dedupe(lv[k].filter((x) => x.slug && x.title && !seen.has(x.slug) && seen.add(x.slug))).map((x) => {
          if (from !== src) return live(x, from);
          if (isA) return live(x, "animasu"); // slug diberi awalan anime~ supaya #/anime/:slug & #/watch tahu sumbernya
          const lo = L.items.find((i) => i.slug === x.slug); // poster asli dari katalog lokal / meta kalau ada
          if (lo) { if (!x.image && lo.image) x.image = lo.image; }
          return applyMeta(x);
        }).sort((a, b) => String(a.time || "99:99").localeCompare(String(b.time || "99:99")));
      });
      if (!isA && L.schedule && typeof L.schedule === "object") {
        EN.filter((k) => !out[k].length).forEach((k) => (out[k] = (L.schedule[k] || []).map((s) => {
          const ref = typeof s === "string" ? { slug: s } : s;
          const it = L.items.find((i) => i.slug === ref.slug);
          return it ? { ...item(it), time: ref.time || "", episode: ref.episode || "" } : null;
        }).filter(Boolean)));
      }
      return out;
    },
  };
})();
