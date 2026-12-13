/* DongRun — pemain custom: Artplayer (enjin) + hls.js + overlay kontrol sendiri.
   Hanya untuk sumber langsung (.m3u8 / .mp4 / .webm). Embed iframe tidak bisa dikontrol dari luar. */
const DongRunPlayer = (() => {
  const VENDOR = "/js/vendor/";
  const loaded = {};
  const load = (src) => loaded[src] || (loaded[src] = new Promise((ok, err) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; err(new Error("Gagal memuat " + src)); };
    document.head.appendChild(s);
  }));

  // v40: satu pengesan bersama dengan Sanka — termasuk Odcdn & link tanpa sambungan fail
  const isHls = (u) => (window.Sanka && Sanka.isHlsUrl ? Sanka.isHlsUrl(u) : /\.m3u8(\?|#|$)/i.test(u));
  const isFile = (u) => /\.(mp4|webm|m4v|mov|ogv)(\?|#|$)/i.test(u);
  const isDirect = (u) => !!u && (window.Sanka && Sanka.isDirect ? Sanka.isDirect(u) : isHls(u) || isFile(u));

  const SVG = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const IC = {
    back: SVG(`<path d="M15 5l-7 7 7 7"/>`),
    lock: SVG(`<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`),
    unlock: SVG(`<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.4-2"/>`),
    fit: SVG(`<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 9l-2.5 3L9 15M15 9l2.5 3-2.5 3"/>`),
    fsIn: SVG(`<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>`),
    fsOut: SVG(`<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>`),
    prev: SVG(`<path d="M6 5v14"/><path d="M19 5.5v13L9 12z" fill="currentColor"/>`),
    next: SVG(`<path d="M18 5v14"/><path d="M5 5.5v13L15 12z" fill="currentColor"/>`),
    play: SVG(`<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>`),
    pause: SVG(`<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/>`),
    sun: SVG(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`),
    vol: SVG(`<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>`),
    mute: SVG(`<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/>`),
    back10: SVG(`<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/><text x="12" y="15.6" text-anchor="middle" font-size="7.4" font-weight="700" fill="currentColor" stroke="none">10</text>`),
    fwd10: SVG(`<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4.5h-4.5"/><text x="12" y="15.6" text-anchor="middle" font-size="7.4" font-weight="700" fill="currentColor" stroke="none">10</text>`),
  };

  const fmt = (t) => {
    t = Math.max(0, Math.floor(t || 0));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60, p = (n) => String(n).padStart(2, "0");
    return (h ? h + ":" + p(m) : p(m)) + ":" + p(s);
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // kecerahan & volume diingat antar episode
  const PREF = "dr_player";
  const prefs = (() => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch (_) { return {}; } })();
  const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch (_) {} };
  const B_MIN = 20, B_MAX = 150; // kecerahan 20%–150%

  /**
   * mount(box, { url, title, episode, hasPrev, hasNext, onPrev, onNext, onEnded, onBack, onError })
   * → { destroy(), toggleFs(), art }
   */
  async function mount(box, o) {
    await load(VENDOR + "artplayer.min.js");
    if (isHls(o.url)) await load(VENDOR + "hls.min.js").catch(() => {});

    // v54: ArtPlayer secara bawaan pause/play bila video disentuh (1 ketukan di mobile, klik di desktop) dan fullscreen bila dwi-klik.
    // Semua itu dimatikan: 1 ketukan = tunjuk/sorok kawalan; pause hanya lewat butang ⏸ atau double-tap tengah (diurus overlay di bawah).
    try { Artplayer.MOBILE_CLICK_PLAY = false; Artplayer.MOBILE_DBCLICK_PLAY = false; Artplayer.DBCLICK_FULLSCREEN = false; Artplayer.AUTO_PLAYBACK_MAX = 0; } catch (_) {}

    const host = document.createElement("div");
    host.className = "art-host";
    box.appendChild(host);

    // ---------- sumber: langsung dulu; gagal → laluan alternatif /api/stream (Referer/Origin diset server) → baru lapor ralat ----------
    const BASE = String((typeof window !== "undefined" && window.DR_PROXY) || "").replace(/\/+$/, "");
    let streamOk;
    const streamReady = () => streamOk || (streamOk = fetch(BASE + "/api/stream?probe=1", { cache: "no-store" }).then((r) => r.status === 204).catch(() => false));
    const viaProxy = (u) => { const rf = (window.DR_REFS || {})[u]; return BASE + "/api/stream?u=" + encodeURIComponent(u) + (rf ? "&ref=" + encodeURIComponent(rf) : ""); };
    const note = (ok) => { try { window.Sanka && Sanka.noteServer && Sanka.noteServer(o.url, ok); } catch (_) {} };
    let curSrc = o.url, proxied = false, started = false, dead = false, stallT = null;

    let hls = null;
    const startHls = (video, url, a) => {
      if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
      hls = new Hls({ abrEwmaDefaultEstimate: 5000000, maxBufferLength: 40, startFragPrefetch: true, enableWorker: true, manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 2, fragLoadingMaxRetry: 3 });
      if (a) a.hls = hls;
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => buildLevels());
      hls.on(Hls.Events.LEVEL_SWITCHED, () => updateQ());
      hls.on(Hls.Events.ERROR, (_, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR && started) hls.startLoad();
        else if (d.type === Hls.ErrorTypes.MEDIA_ERROR && started) hls.recoverMediaError();
        else failOver(d);
      });
    };
    const art = new Artplayer({
      container: host,
      url: o.url,
      type: isHls(o.url) ? "m3u8" : "",
      autoplay: false, muted: false, volume: 1,
      playsInline: true, autoSize: false, autoMini: false, autoOrientation: false,
      setting: false, pip: false, fullscreen: false, fullscreenWeb: false, playbackRate: false,
      aspectRatio: false, flip: false, screenshot: false, subtitleOffset: false, miniProgressBar: false,
      lock: false, gesture: false, fastForward: false, hotkey: false, autoPlayback: false,
      backdrop: false, mutex: true, theme: "#e50914", controls: [], contextmenu: [], layers: [],
      moreVideoAttr: { preload: "auto" },
      customType: {
        m3u8(video, url, a) {
          if (window.Hls && Hls.isSupported()) {
            startHls(video, url, a);
            a.on("destroy", () => { try { hls && hls.destroy(); } catch (_) {} });
          } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
            video.src = url; // Safari / iOS: HLS native
          } else setTimeout(() => failOver(new Error("HLS tidak didukung")), 0);
        },
      },
    });

    const $p = art.template.$player;
    const v = art.video;
    v.setAttribute("webkit-playsinline", "");
    $p.classList.add("pl-root");
    // pengaman tambahan: klik yang sampai ke <video> tidak dibenarkan menjalankan toggle bawaan ArtPlayer
    $p.addEventListener("click", (e) => { if (e.target === v) e.stopImmediatePropagation(); }, true);
    $p.addEventListener("dblclick", (e) => { if (e.target === v) e.stopImmediatePropagation(); }, true);

    async function failOver(err) {
      if (dead) return;
      if (!proxied && o.url && !o.noProxy && (await streamReady())) {
        proxied = true; started = false;
        clearTimeout(stallT);
        toast("Mencuba laluan alternatif…");
        ui.classList.add("pl-wait");
        curSrc = viaProxy(o.url);
        if (isHls(o.url) && window.Hls && Hls.isSupported()) startHls(v, curSrc, art);
        else { v.src = curSrc; v.load(); v.play().catch(() => {}); }
        arm();
        return;
      }
      note(false);
      // v65: tunjuk host + sebab gagal supaya jelas server mana yang bermasalah (dan simpan URL untuk /api/stream?u=…&dbg=1)
      try {
        const why = String((err && (err.message || err.details || err.type)) || err || "gagal");
        console.warn("[DongRun] sumber gagal:", o.url, why);
        localStorage.setItem("dr:lastfail", JSON.stringify({ u: o.url, e: why, t: Date.now() }));
      } catch (_) {}
      o.onError && o.onError(err);
    }
    // sumber yang "diam" (tiada metadata dalam 20 dtk) dianggap gagal juga
    function arm() { clearTimeout(stallT); stallT = setTimeout(() => { if (!started && !dead) failOver(new Error("timeout")); }, 8000); } // v81: 20s → 12s (langsung) + 12s (laluan alternatif); dulu sampai 40s sebelum pindah server

    // ---------- UI ----------
    const ui = document.createElement("div");
    ui.className = "pl-ui pl-show";
    ui.innerHTML = `
      <div class="pl-stage"></div>
      <div class="pl-shade"></div>
      <div class="pl-top pl-grp">
        <button class="pl-ic pl-back" aria-label="Kembali">${IC.back}</button>
        <div class="pl-title"><b>${esc(o.title)}</b>${o.episode !== "" && o.episode != null ? `<span>Episode ${esc(o.episode)}</span>` : ""}</div>
        <div class="pl-tr">
          <button class="pl-ic pl-lockbtn" aria-label="Kunci layar">${IC.lock}</button>
          <button class="pl-chip pl-fitbtn" aria-label="Penuhkan skrin">Fill</button>
        </div>
      </div>
      <div class="pl-side pl-left" data-k="b">
        <span class="pl-pct">100%</span><div class="pl-vbar"><i></i></div><span class="pl-sico">${IC.sun}</span>
      </div>
      <div class="pl-side pl-right" data-k="v">
        <span class="pl-pct">100%</span><div class="pl-vbar"><i></i></div><span class="pl-sico">${IC.vol}</span>
      </div>
      <div class="pl-rip pl-rl"><span>${IC.back10}</span><b>-10 dtk</b></div>
      <div class="pl-rip pl-rr"><span>${IC.fwd10}</span><b>+10 dtk</b></div>
      <div class="pl-flash"></div>
      <div class="pl-spin"></div>
      <div class="pl-bot pl-grp">
        <div class="pl-seek"><div class="pl-track"><b class="pl-buf"></b><b class="pl-fill"></b><em class="pl-knob"></em></div></div>
        <div class="pl-row">
          <div class="pl-ctl">
            <button class="pl-ic pl-play" aria-label="Putar / Jeda">${IC.play}</button>
            <button class="pl-ic pl-b10" aria-label="Mundur 10 detik">${IC.back10}</button>
            <button class="pl-ic pl-f10" aria-label="Maju 10 detik">${IC.fwd10}</button>
            <span class="pl-time"><span class="pl-cur">00:00</span> / <span class="pl-dur">00:00</span></span>
          </div>
          <div class="pl-opts">
            <button class="pl-ic pl-prev" aria-label="Episode sebelumnya">${IC.prev}</button>
            <button class="pl-ic pl-next" aria-label="Episode berikutnya">${IC.next}</button>
            <div class="pl-qwrap"><button class="pl-chip pl-q">Auto</button><div class="pl-menu" hidden></div></div>
            <button class="pl-chip pl-spd" aria-label="Kecepatan">1x</button>
            <button class="pl-ic pl-fsbtn" aria-label="Layar penuh">${IC.fsIn}</button>
          </div>
        </div>
      </div>
      <div class="pl-mini"><i></i></div>
      <button class="pl-ic pl-unlock" aria-label="Buka kunci">${IC.unlock}</button>
      <div class="pl-toast"></div>`;
    $p.appendChild(ui);
    const $ = (s) => ui.querySelector(s);
    const $$ = (s) => [...ui.querySelectorAll(s)];

    // ---------- koordinat tempatan (benar walau pemain diputar 90° di mod layar penuh) ----------
    let rotated = false;
    const loc = (e, el) => {
      const r = el.getBoundingClientRect();
      return rotated
        ? { x: e.clientY - r.top, y: r.right - e.clientX, w: r.height, h: r.width }
        : { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    };

    // ---------- tampil / sembunyi ----------
    // Auto-hide: IDLE ms tanpa sentuhan → kawalan hilang (saat main). Saat pause: kawalan tetap, hanya bar kecerahan/volume/kunci hilang (pl-idle).
    const IDLE = 3000;
    let hideT = null, locked = false, menuOpen = false;
    const showUI = (hold) => {
      ui.classList.add("pl-show");
      ui.classList.remove("pl-idle");
      clearTimeout(hideT);
      if (hold || menuOpen) return;
      hideT = setTimeout(() => {
        if (menuOpen || dragging) return;
        if (v.paused) ui.classList.add("pl-idle"); else ui.classList.remove("pl-show");
      }, IDLE);
    };
    const hideUI = () => { if (menuOpen) closeMenu(); clearTimeout(hideT); ui.classList.remove("pl-show", "pl-idle"); };
    const toast = (msg) => {
      const t = $(".pl-toast"); t.textContent = msg; t.classList.add("on");
      clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 900);
    };
    const flash = (svg) => { const f = $(".pl-flash"); f.innerHTML = svg; f.classList.remove("go"); void f.offsetWidth; f.classList.add("go"); };

    // ---------- play / pause (HANYA butang ⏸ atau double-tap tengah) ----------
    const syncPlay = () => { $(".pl-play").innerHTML = v.paused ? IC.play : IC.pause; ui.classList.toggle("pl-paused", v.paused); };
    const toggle = () => { v.paused ? v.play().catch(() => {}) : v.pause(); };
    $(".pl-play").onclick = () => { toggle(); showUI(); };
    v.addEventListener("play", () => { syncPlay(); showUI(); });
    v.addEventListener("pause", () => { syncPlay(); showUI(); });
    v.addEventListener("waiting", () => ui.classList.add("pl-wait"));
    ["playing", "canplay", "seeked"].forEach((e) => v.addEventListener(e, () => ui.classList.remove("pl-wait")));
    v.addEventListener("playing", () => { if (!started) { started = true; clearTimeout(stallT); if (!proxied) note(true); } });
    v.addEventListener("loadedmetadata", () => { started = true; clearTimeout(stallT); });
    v.addEventListener("ended", () => { showUI(); o.onEnded && o.onEnded(); });
    v.addEventListener("error", () => { if (!hls) failOver(v.error); });
    arm();

    // ---------- prev / next ----------
    const pv = $(".pl-prev"), nx = $(".pl-next");
    pv.disabled = !o.hasPrev; nx.disabled = !o.hasNext;
    pv.onclick = () => o.hasPrev && o.onPrev && o.onPrev();
    nx.onclick = () => o.hasNext && o.onNext && o.onNext();

    // ---------- progress / masa ----------
    const fill = $(".pl-fill"), buf = $(".pl-buf"), knob = $(".pl-knob"), curEl = $(".pl-cur"), durEl = $(".pl-dur"), mini = $(".pl-mini i");
    let dragging = false, dragT = 0;
    const paintTime = () => {
      const d = v.duration || 0, c = dragging ? dragT : v.currentTime;
      const pct = d && isFinite(d) ? clamp(c / d, 0, 1) * 100 : 0;
      fill.style.width = pct + "%"; knob.style.left = pct + "%"; mini.style.width = pct + "%";
      curEl.textContent = fmt(c); durEl.textContent = d && isFinite(d) ? fmt(d) : "--:--";
      try { const b = v.buffered; buf.style.width = d && b.length ? (b.end(b.length - 1) / d) * 100 + "%" : "0%"; } catch (_) {}
    };
    ["timeupdate", "progress", "loadedmetadata", "durationchange"].forEach((e) => v.addEventListener(e, paintTime));
    const seekFrom = (e) => {
      const l = loc(e, $(".pl-track"));
      dragT = clamp(l.x / l.w, 0, 1) * (v.duration || 0);
      paintTime();
    };
    const seekEl = $(".pl-seek");
    seekEl.addEventListener("pointerdown", (e) => { dragging = true; seekEl.setPointerCapture(e.pointerId); seekFrom(e); showUI(true); });
    seekEl.addEventListener("pointermove", (e) => { if (dragging) { seekFrom(e); toast(fmt(dragT) + " / " + fmt(v.duration)); } });
    const endSeek = () => { if (!dragging) return; dragging = false; if (v.duration) v.currentTime = dragT; paintTime(); showUI(); };
    seekEl.addEventListener("pointerup", endSeek);
    seekEl.addEventListener("pointercancel", endSeek);
    const seekBy = (sec) => { if (!v.duration) return; v.currentTime = clamp(v.currentTime + sec, 0, v.duration); paintTime(); };
    $(".pl-b10").onclick = () => { seekBy(-10); toast("-10 dtk"); showUI(); };
    $(".pl-f10").onclick = () => { seekBy(10); toast("+10 dtk"); showUI(); };

    // ---------- kecerahan & volume (bar tegak + swipe) ----------
    const sides = {
      b: { el: $(".pl-left"), min: B_MIN, max: B_MAX, get: () => prefs.b ?? 100, set(x) { prefs.b = Math.round(x); v.style.filter = `brightness(${prefs.b / 100})`; } },
      v: { el: $(".pl-right"), min: 0, max: 100, get: () => Math.round((v.muted ? 0 : v.volume) * 100), set(x) { v.muted = x <= 0; v.volume = clamp(x / 100, 0, 1); prefs.v = Math.round(x); } },
    };
    const paintSide = (k) => {
      const s = sides[k], val = s.get(), pct = ((val - s.min) / (s.max - s.min)) * 100;
      s.el.querySelector("i").style.height = clamp(pct, 0, 100) + "%";
      s.el.querySelector(".pl-pct").textContent = val + "%";
      if (k === "v") s.el.querySelector(".pl-sico").innerHTML = val === 0 ? IC.mute : IC.vol;
    };
    let sideT = null;
    const flashSide = (k) => { sides[k].el.classList.add("pl-adj"); clearTimeout(sideT); sideT = setTimeout(() => $$(".pl-side").forEach((x) => x.classList.remove("pl-adj")), 900); };
    const setSide = (k, x) => { const s = sides[k]; s.set(clamp(x, s.min, s.max)); paintSide(k); savePrefs(); flashSide(k); };
    sides.b.set(prefs.b ?? 100);
    if (prefs.v != null) { v.volume = clamp(prefs.v / 100, 0, 1); }
    paintSide("b"); paintSide("v");
    v.addEventListener("volumechange", () => paintSide("v"));

    $$(".pl-side").forEach((el) => {
      const k = el.dataset.k, bar = el.querySelector(".pl-vbar");
      const at = (e) => { const l = loc(e, bar), s = sides[k]; setSide(k, s.min + (1 - clamp(l.y / l.h, 0, 1)) * (s.max - s.min)); };
      let on = false;
      el.addEventListener("pointerdown", (e) => { on = true; el.setPointerCapture(e.pointerId); at(e); showUI(true); });
      el.addEventListener("pointermove", (e) => { if (on) at(e); });
      const up = () => { if (on) { on = false; showUI(); } };
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    });

    // ---------- gestur di layar ----------
    //  • 1 ketukan (di mana-mana, termasuk TENGAH)  → hanya tunjuk / sorok kawalan. TIDAK pause.
    //  • double-tap kiri (<35%) = -10 dtk · kanan (>65%) = +10 dtk (ketuk terus-menerus = +10 lagi) · tengah = ▶/⏸
    //  • swipe tegak kiri = kecerahan, kanan = volume · swipe mendatar = cari (seek)
    const stage = $(".pl-stage");
    let g = null, lastTap = { t: 0, side: "" }, accV = 0, accT = null, lastSide = "";
    const ripple = (side, total) => {
      const el = $(side === "l" ? ".pl-rl" : ".pl-rr");
      el.querySelector("b").textContent = (side === "l" ? "-" : "+") + total + " dtk";
      el.classList.remove("go"); void el.offsetWidth; el.classList.add("go");
    };
    stage.addEventListener("pointerdown", (e) => {
      stage.setPointerCapture(e.pointerId);
      const l = loc(e, stage);
      g = { x: l.x, y: l.y, t: Date.now(), zone: l.x / l.w, w: l.w, h: l.h, mode: null, base: null, from: v.currentTime };
    });
    stage.addEventListener("pointermove", (e) => {
      if (!g || locked) return;
      const l = loc(e, stage), dx = l.x - g.x, dy = l.y - g.y;
      if (!g.mode && Math.hypot(dx, dy) > 12) {
        if (Math.abs(dy) > Math.abs(dx) && (g.zone < 0.4 || g.zone > 0.6)) { g.mode = g.zone < 0.5 ? "b" : "v"; g.base = sides[g.mode].get(); }
        else if (Math.abs(dx) > Math.abs(dy) && v.duration) g.mode = "x";
        else g.mode = "n"; // swipe tegak di tengah — diabaikan
      }
      if (g.mode === "b" || g.mode === "v") {
        const s = sides[g.mode];
        setSide(g.mode, g.base + (-dy / (g.h * 0.75)) * (s.max - s.min));
        showUI(true);
      } else if (g.mode === "x") {
        g.to = clamp(g.from + (dx / g.w) * Math.min(120, v.duration), 0, v.duration);
        toast(fmt(g.to) + " / " + fmt(v.duration));
      }
    });
    const gEnd = (e) => {
      if (!g) return;
      const m = g; g = null;
      if (m.mode === "b" || m.mode === "v") { showUI(); return; }
      if (m.mode === "x") { if (m.to != null) { v.currentTime = m.to; paintTime(); } return; }
      if (m.mode === "n" || Date.now() - m.t > 450) return;
      // ---- ketukan ----
      if (locked) { ui.classList.toggle("pl-unl", !ui.classList.contains("pl-unl")); clearTimeout(gEnd._t); gEnd._t = setTimeout(() => ui.classList.remove("pl-unl"), IDLE); return; }
      const now = Date.now();
      const side = m.zone < 0.35 ? "l" : m.zone > 0.65 ? "r" : "c";
      if (now - lastTap.t < 320 && lastTap.side === side) { // ketukan ke-2 (atau berikutnya) = double-tap
        clearTimeout(gEnd._single);
        lastTap = { t: now, side };
        if (side === "c") { lastTap.t = 0; toggle(); flash(v.paused ? IC.play : IC.pause); showUI(); return; }
        clearTimeout(accT); accV = (lastSide === side ? accV : 0) + 10; lastSide = side; accT = setTimeout(() => { accV = 0; lastSide = ""; }, 800);
        seekBy(side === "l" ? -10 : 10);
        ripple(side, accV);
        showUI();
        return;
      }
      lastTap = { t: now, side };
      clearTimeout(gEnd._single);
      // ketukan tunggal: hanya tunjuk / sorok kawalan (BUKAN pause)
      gEnd._single = setTimeout(() => {
        if (ui.classList.contains("pl-show") && !ui.classList.contains("pl-idle") && !v.paused) hideUI(); else showUI();
      }, 260);
    };
    stage.addEventListener("pointerup", gEnd);
    stage.addEventListener("pointercancel", () => { g = null; });

    // ---------- kecepatan (satu chip, ketuk untuk ganti) ----------
    const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
    let si = 0;
    $(".pl-spd").onclick = () => { si = (si + 1) % SPEEDS.length; v.playbackRate = SPEEDS[si]; $(".pl-spd").textContent = SPEEDS[si] + "x"; $(".pl-spd").classList.toggle("on", SPEEDS[si] !== 1); showUI(); };

    // ---------- kualitas ----------
    const qBtn = $(".pl-q"), menu = $(".pl-menu");
    let curLevel = -1;
    const closeMenu = () => { menu.hidden = true; menuOpen = false; };
    function updateQ() {
      if (hls && hls.levels && hls.levels.length) {
        qBtn.textContent = hls.autoLevelEnabled || curLevel < 0
          ? "Auto" : (hls.levels[curLevel].height ? hls.levels[curLevel].height + "p" : "Lv " + (curLevel + 1));
      } else if (v.videoHeight) qBtn.textContent = v.videoHeight + "p";
      qBtn.classList.toggle("static", !(hls && hls.levels && hls.levels.length > 1));
    }
    function buildLevels() {
      if (!hls || hls.levels.length < 2) return updateQ();
      const rows = hls.levels.map((l, i) => ({ i, label: l.height ? l.height + "p" : Math.round(l.bitrate / 1000) + "k", h: l.height || 0 })).sort((a, b) => b.h - a.h || b.i - a.i);
      menu.innerHTML = [`<button data-l="-1" class="on">Auto</button>`].concat(rows.map((r) => `<button data-l="${r.i}">${esc(r.label)}</button>`)).join("");
      updateQ();
    }
    menu.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-l]"); if (!b || !hls) return;
      curLevel = +b.dataset.l;
      hls.currentLevel = curLevel; // -1 = auto
      menu.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      closeMenu(); updateQ(); showUI();
    });
    qBtn.addEventListener("click", () => {
      if (!(hls && hls.levels.length > 1)) return toast(v.videoHeight ? "Kualitas: " + v.videoHeight + "p" : "Hanya satu kualitas");
      menu.hidden = !menu.hidden; menuOpen = !menu.hidden; showUI(menuOpen);
    });
    v.addEventListener("loadedmetadata", updateQ);
    v.addEventListener("resize", updateQ);

    // ---------- fit / zoom ----------
    $(".pl-fitbtn").onclick = () => { const on = v.style.objectFit !== "cover"; v.style.objectFit = on ? "cover" : "contain"; $(".pl-fitbtn").classList.toggle("on", on); toast(on ? "Fill" : "Fit"); showUI(); };

    // ---------- layar penuh WAJIB melintang ----------
    // 1) Fullscreen API + screen.orientation.lock("landscape")  (Android / desktop)
    // 2) kalau lock ditolak ATAU layar masih portrait selepas lock → putar CSS 90° (sama seperti pemain iframe)
    // 3) iPhone (tiada Fullscreen API untuk elemen) → layar penuh semu + putar CSS 90°
    const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
    const reqFs = box.requestFullscreen || box.webkitRequestFullscreen; // v54: elemen fullscreen = kotak luar; yang diputar ialah `host` di dalamnya (elemen fullscreen sendiri dipaksa 100%×100% oleh pelayar, tak boleh diputar)
    const outFs = document.exitFullscreen || document.webkitExitFullscreen;
    const canFs = !!(reqFs && (document.fullscreenEnabled || document.webkitFullscreenEnabled));
    const coarse = !!(window.matchMedia && matchMedia("(pointer:coarse)").matches);
    const root = document.documentElement;
    let fake = false, lockFailed = false, lockT = null;
    const isFs = () => fsEl() === box || fake;
    const isPortrait = () => window.innerHeight > window.innerWidth;
    const lockLand = async () => {
      lockFailed = true;
      try { if (screen.orientation && screen.orientation.lock) { await screen.orientation.lock("landscape"); lockFailed = false; } } catch (_) {}
      applyRot();
      clearTimeout(lockT);
      lockT = setTimeout(() => { if (isFs() && coarse && isPortrait()) { lockFailed = true; applyRot(); } }, 700); // "berhasil" tapi layar tetap portrait → putar CSS
    };
    const unlockLand = () => { clearTimeout(lockT); try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (_) {} };
    function applyRot() {
      rotated = isFs() && coarse && isPortrait() && (fake || lockFailed);
      host.classList.toggle("pl-hrot", rotated);
    }
    function syncFs() {
      const on = isFs();
      $p.classList.toggle("pl-fs", on);
      host.classList.toggle("pl-hfake", fake);
      root.classList.toggle("pl-noscroll", on);
      $(".pl-fsbtn").innerHTML = on ? IC.fsOut : IC.fsIn;
      if (on && fsEl() === box) lockLand(); else if (!on) { lockFailed = false; unlockLand(); }
      applyRot();
    }
    async function enterFs() {
      fake = false;
      if (canFs) {
        try { await reqFs.call(box, { navigationUI: "hide" }); } catch (_) { fake = true; }
      } else fake = true;
      syncFs();
      if (fsEl() === box) await lockLand(); // dipanggil tepat selepas gesture pengguna
    }
    async function exitFs() {
      if (fsEl() === box && outFs) { try { await outFs.call(document); } catch (_) {} }
      fake = false;
      syncFs();
    }
    const toggleFs = () => (isFs() ? exitFs() : enterFs());
    const onFsChange = () => syncFs(); // termasuk keluar lewat Esc / gesture sistem
    ["fullscreenchange", "webkitfullscreenchange"].forEach((e) => document.addEventListener(e, onFsChange));
    ["resize", "orientationchange"].forEach((e) => window.addEventListener(e, applyRot));
    $(".pl-fsbtn").onclick = () => { toggleFs(); showUI(); };
    $(".pl-back").onclick = () => { if (isFs()) exitFs(); else o.onBack && o.onBack(); };

    // ---------- kunci layar ----------
    const setLock = (on) => {
      locked = on; ui.classList.toggle("pl-locked", on); ui.classList.remove("pl-unl");
      if (on) { closeMenu(); ui.classList.remove("pl-show"); ui.classList.add("pl-unl"); setTimeout(() => ui.classList.remove("pl-unl"), IDLE); toast("Layar dikunci"); }
      else { showUI(); toast("Kunci dibuka"); }
    };
    $(".pl-lockbtn").onclick = () => setLock(true);
    $(".pl-unlock").onclick = () => setLock(false);

    // ---------- papan kekunci ----------
    const onKey = (e) => {
      if (locked || /INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ""))) return;
      if (e.code === "Space") { e.preventDefault(); toggle(); showUI(); }
      else if (e.code === "ArrowRight") { seekBy(10); toast("+10 dtk"); showUI(); }
      else if (e.code === "ArrowLeft") { seekBy(-10); toast("-10 dtk"); showUI(); }
      else if (e.code === "KeyF") toggleFs();
    };
    document.addEventListener("keydown", onKey);

    syncPlay(); paintTime(); updateQ();
    v.play().catch(() => showUI()); // autoplay mungkin diblokir → tampil kontrol

    return {
      art,
      host,
      isFs,
      toggleFs,
      destroy() {
        dead = true;
        clearTimeout(stallT); clearTimeout(hideT); clearTimeout(sideT);
        document.removeEventListener("keydown", onKey);
        [("fullscreenchange"), ("webkitfullscreenchange")].forEach((e) => document.removeEventListener(e, onFsChange));
        ["resize", "orientationchange"].forEach((e) => window.removeEventListener(e, applyRot));
        if (fsEl() === box && outFs) { try { outFs.call(document); } catch (_) {} }
        fake = false; root.classList.remove("pl-noscroll"); unlockLand();
        try { art.destroy(true); } catch (_) {}
        host.remove();
      },
    };
  }

  return { mount, isDirect, isHls };
})();
