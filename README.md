## v68 — Sanka Anime (Oploverz + Animekuindo) DIBUANG
- Semua anime kini dari senplay: **Otakudesu → Animasu → Winbu** (senarai Anime/Tamat/Baru/Popular/Movie, genre, jadual = Animasu, carian, episod + resolver Server 1).
- **Sanka Donghua (Anichin, Donghub) tetap ada** — tak diubah.
- Tiada lagi panggilan ke `/oploverz` atau `/animekuindo` (diuji: 0 panggilan).
- Slug lama `anime~`/`kuindo~` (riwayat/watchlist): episod terus dicari di senplay lewat tajuk dari slug; halaman detail tunjuk mesej "sumber lama dibuang, cari lagi". Kod PATHS lama dibiarkan (tak dipanggil).

## v67 — anime: Otakudesu + Animasu + Winbu (senplay) + resolver
**Deploy semula ke Vercel** (api/senplay.js membenarkan 3 penyedia baharu).
- Tiga sumber anime: Otakudesu (`otk~`), Animasu (`asu~`), Winbu (`wnb~`) — lewat proksi `/senplay/*`. Tab Jelajah: Otakudesu/Animasu (+Ongoing), Winbu (+Popular). Carian turut menambah judul yang belum ada dari sumber lain.
- **Resolver untuk anime**: episod Oploverz/Animekuindo yang kosong ("Sumber video tidak tersedia") atau hanya iframe → cari tajuk+episod yang sama di 3 penyedia → `/episode/:slug/stream` → fail langsung jadi Server 1 (ArtPlayer). Padanan ketat (tajuk + musim/Part mesti sama) supaya tak salah episod; kalau tak jumpa, tak ada yang berubah.
- Laju: resolver dimulakan serentak sebaik percubaan pertama sumber utama kosong (tak menunggu 3 ulangan ±3.7s). Diuji dengan upstream palsu: 3.7s → 1.2s.
- Belum diuji pada senplay sebenar. Diagnostik: `/api/health?sen=/otakudesu/anime/latest`.

## v66 — laju: custom player (ArtPlayer) jadi Server 1 tanpa lambat
- **Punca lambat (salah saya di v64)**: carian menunggu SEMUA penyedia (senplay boleh lambat / parameter salah = 5 percubaan berurutan); panggilan senplay turut antri di belakang gerbang Sanka (maks 2 serentak).
- Carian: senplay dihad **3.5s** & jalan serentak — hasil sumber lain tak lagi menunggu.
- senplay punya antrean rangkaian sendiri (tak antri di belakang Sanka).
- Episod donghua (Anichin/Donghub): resolver senplay dimulakan **serentak** dengan permintaan episod (slug sama di Donghive & AnimeXin, plus cari tajuk), kembali sebaik **yang pertama** dapat fail langsung (+1.5s untuk yang lain), maks tunggu 5s → Server 1 terus ArtPlayer, bukan iframe dahulu lalu bertukar. Hasil di-memo 5 minit.
- Anime (Oploverz/Animekuindo): TIADA resolver senplay (Donghive/AnimeXin ialah sumber donghua). "Sumber video tidak tersedia" = Sanka tak beri video untuk episod itu.

## v65 — diagnosa "Mencuba laluan alternatif…"
- `/api/stream?u=<url video>&dbg=1` → JSON: status/jenis tiap varian Referer (termasuk Referer senplay.web.id) — tanpa mengalirkan video.
- Proksi `/api/stream` kini juga mencuba Referer `senplay.web.id` (atau `&ref=<origin>`).
- Pemain: bila sumber gagal, toast tunjuk host + sebab, URL disimpan di `localStorage["dr:lastfail"]` dan console.

## v64 — senplay.web.id (Donghive + AnimeXin) + resolver
**Wajib deploy semula ke Vercel** (fungsi baharu `api/senplay.js`, `vercel.json` berubah).
- **Penyedia baharu**: Donghive (`/api/donghive/...`) dan AnimeXin (`/api/animexin/...`) dari https://senplay.web.id/donghua — lewat proksi same-origin `/senplay/*` (`api/senplay.js`; hanya dua penyedia itu dibenarkan).
- **Resolver → Server 1**: `/episode/:slug/stream` (pelayan mereka mengurai hos luar jadi `.m3u8`/`.mp4`) dipanggil untuk SETIAP episod Donghua (Anichin, Donghub, Donghive, AnimeXin) lalu fail langsung dinaikkan jadi Server 1 di ArtPlayer (tanpa iframe/iklan). Gagal → pemain lama jalan seperti biasa.
- **Jelajah**: tab Donghive, Donghive Popular, AnimeXin, AnimeXin Popular. **Cari**: judul yang belum ada dari sumber lain ditambah dari kedua penyedia ini. Slug berawalan `dhv~` / `axn~`.
- **Diagnostik**: `/api/health?sen=/donghive/manga/latest` atau `?sen=/donghive/episode/<slug>/stream` → status, struktur JSON, dan stream yang terbaca. **Tampal keluarannya kalau senarai/episod kosong** (nama parameter `page`/`q` dan bentuk JSON dianggap; saya tak bisa memanggil API sebenar dari sini).
- Diuji dengan upstream palsu: senarai, cari (percubaan parameter berurutan), `/stream` → Server 1. **Belum diuji** pada senplay & Vercel sebenar.

## v60 — sedia untuk public
**Wajib deploy semula ke Vercel** (ada fungsi baharu `api/page.js`, `api/sitemap.js` dan `vercel.json` berubah).
- **Home**: senarai Donghua + Anime dimuat serentak & disimpan (`dr:home`), poster Anime dipanaskan; tab Semua/Donghua/Anime terus keluar.
- **Keutamaan rangkaian**: halaman yang dibuka mendahului kerja latar (lencana kad, semakan episod).
- **Episod**: episod pudar (dijana) diganti dengan episod nyata daripada sumber kembar (tajuk & musim mesti sama); 30 siri terakhir di-cache (`dr:det:*`). Kalau kedua-dua sumber tiada, ia kekal pudar.
- **Tonton**: tunggu maks 2.5s untuk fail langsung sumber kembar sebelum guna iframe; penapis Terlama | Terbaru; Rekomendasi Serupa.
- **SEO**: `/anime/:slug` (meta dinamik), `/sitemap.xml`, `robots.txt`, canonical + OpenGraph. Domain ditetapkan dalam `index.html`, `robots.txt`, `js/app.js`, `api/page.js`, `api/sitemap.js`.
- **Semak satu siri**: `/api/health?d=<slug>&s=donghua` → jumlah episod yang sumber beri.

## v59
- **4 bingkai baharu** (semua terbuka untuk Developer): Gerhana Bulan Darah (Lv. 300), Sayap Malaikat Jatuh (Lv. 750), Pedang Dewa Langit (Lv. 1500), Raja Iblis Abadi (Lv. 3500). `FRAME_LIST` + `GLOW` di `js/app.js`, `FRAME_REQ` di `api/auth.js` (wajib deploy semula supaya server terima bingkai 11–14; Developer kini boleh simpan bingkai Infinity).
- **Ralat lebih stabil**: `API.episode` cuba 3 kali (jeda 1.2s/2.5s) lalu cuba sumber kembar sebelum mengalah; retry senyap bertingkat 2s/4s/7s (maks 3, sekatan 403/429/503 hanya 1 kali selepas 6s) di Detail, Tonton, Home & senarai; tiada sumber → 1 ambil semula; mesej teknis (HTTP/JSON/timeout) disembunyikan, butang "Coba lagi" memuat semula halaman semasa. Semua server gagal → kad "Coba lagi" di pemain (bukan toast).
- **Susunan episod**: `sortEps` di `fullDetail` → Detail Siri & Tonton sentiasa 1, 2, 3 … hujung ("Episode N", "12.5" dibaca; Movie/OVA di belakang). "Episode Terbaru" kini 10 episod terakhir.
- **Server 1 = fail langsung**: `.mp4/.m3u8/Odcdn` sentiasa di depan semua embed (walau peranti pernah gagal padanya); `youtube.googleapis.com` / youtube embed paling belakang antara embed biasa. Fail langsung dari sumber kembar yang tiba lewat pun dinaikkan jadi Server 1 kalau pengguna belum pilih server sendiri.

## v56
- `api/sanka/[...path].js` → `api/sanka.js`; `vercel.json` menghantar laluan melalui `?__p=`.
- Had masa proxy 20s, klien 22s, maks 3 permintaan serentak.
- Leaderboard di `#/profile?p=leaderboard`; pil Home di bawah header; skrin log masuk baharu.
- Jika upload secara manual, pastikan folder lama `api/sanka/` dipadam.

# DongRun

## Perubahan v54 — proxy header penuh, episod lengkap, pemain gaya Bilibili/Netflix
**Wajib deploy semula ke Vercel** (ada fail fungsi baharu). Selepas deploy buka `https://DOMAIN-KAMU/api/health` → `sanka.status` mesti 200, `version` = 54.

**1. API / stream / episod**
- `api/sanka/[...path].js` (baharu) — `/sanka/*` kini fungsi Vercel (bukan rewrite polos): hantar header pelayar penuh (User-Agent, Accept-Language, Referer, Origin, Sec-Fetch-*, sec-ch-ua) ke SankaVollerei, cuba ulang dengan 3 profil pelayar, tolak balasan "banned / Cloudflare challenge", cache CDN (`s-maxage`). `vercel.json` rewrite `/sanka/:path*` → `/api/sanka/:path*`.
- `api/stream.js` (baharu) — proksi PEMUTARAN (Range/206 + tulis semula .m3u8) dengan Referer/Origin dari sisi server. Pemain hanya memakainya sebagai cadangan bila fail langsung gagal / "Video blocked", sebelum pindah server.
- `js/sanka.js` — `findEpisodes` kini **menggabung SEMUA senarai episod** dalam respons (bukan satu sahaja); `fillEpisodeGaps` menjana episod 1…N yang hilang dari pola slug (ditanda `synth`, butangnya pudar/putus-putus; kalau sumber tiada → mesej "belum tersedia"). Kalau pola slug tak seragam, tiada apa dijana.
- Susunan server: **Odcdn dulu**, lalu fail langsung lain, embed dikenal, lain-lain; yang menolak iframe paling bawah. Peranti **belajar** (`dr:srvstat`): host yang pernah main naik, host yang berulang gagal turun. Butang baru "⏭ Video blocked? Coba server berikutnya" di halaman Tonton.
- `normWatch`: kalau tiada stream ditemui lewat kunci bernama, imbas semua medan untuk iframe / host pemutar / fail langsung.
- Diagnostik: `/api/health?d=<slug>&s=donghua` → jumlah episod terbaca, Ep terkecil/terbesar, bilangan dijana, struktur respons. **Kalau Renegade Immortal masih mula dari Ep 75, tampal keluaran ini** — saya tak dapat memanggil API sebenar dari sini.

**2. Pemain ArtPlayer (js/player.js + css)**
- 1 ketukan di mana-mana (termasuk tengah) = tunjuk/sorok kawalan sahaja. Pause hanya: butang ⏸, atau double-tap tengah. Punca asal: butang ▶/⏸ besar duduk di tengah skrin. Kini dibuang; juga `Artplayer.MOBILE_CLICK_PLAY/DBCLICK` dimatikan.
- Double-tap kiri −10s / kanan +10s (ketuk berterusan menambah: 10→20→30), butang −10/+10 di bar, swipe mendatar untuk cari, masa `00:00 … 24:00`, garis kemajuan nipis bila kawalan tersembunyi, bar kaca lutsinar.
- Fullscreen (⛶): `screen.orientation.lock('landscape')`; kalau ditolak atau layar masih portrait selepas 0.7s → putar CSS 90°. **Punca bug v53**: elemen fullscreen asli dipaksa 100%×100% oleh pelayar (!important pelayar menang), jadi putaran CSS tak pernah jalan. Kini elemen dalam (`.art-host`) yang diputar. Pemain iframe juga disahkan semula selepas lock.

**Diuji** (Chromium emulasi telefon + video tempatan): tap tengah tak pause, double-tap ±10s, double-tap tengah pause, butang ⏸/±10, lock('landscape') dipanggil + putaran CSS, tiada ralat JS; proksi `/sanka` diuji dengan upstream palsu (header, ulang, blok → 503, traversal ditolak). **Belum diuji**: SankaVollerei sebenar, Vercel sebenar, Android/iPhone sebenar.

## Perubahan v51 — proxy pindah ke Vercel (Deno Deploy & Val Town dah tutup pendaftaran)
- Tambah `api/dl.js` (muat turun .mp4 terus: stream + `Content-Disposition: attachment` + Range/206) dan `api/health.js` (diagnostik). `api/img.js` dan rewrite `/sanka/*` sudah ada di `vercel.json`.
- **`window.DR_PROXY` kosongkan saja (`""`)** — semuanya same-origin di domain Vercel kamu. Tak perlu daftar platform lain.
- Had masa Vercel: `vercel.json` set `maxDuration: 60` untuk `/api/dl`. Fail > 90 MB (ubah lewat env `DL_MAX_PROXY_MB`) tidak dialir lewat fungsi, tapi dialihkan (302) terus ke pautan asal Odcdn/.mp4 supaya tak terpotong.
- Butang Download cek `/api/dl?probe=1`; kalau fungsi tiada (hos bukan Vercel) → fail dibuka di tab baru.
- Uji dulu selepas deploy: buka `https://DOMAIN-KAMU/api/health` → `sanka.status` mesti 200. Kalau 403/503, IP Vercel disekat sumber.
- Diuji tempatan: probe 204, download 200 + attachment, Range 206, HTML ditolak, fail besar → 302. **Belum diuji** di Vercel sebenar / host Odcdn sebenar.

## Perubahan v50 — proxy pindah ke Val Town + kad poster seragam
- Deno Deploy tutup pendaftaran baharu (tutup April 2027) → tambah `proxy/valtown-proxy.ts` (kod sama, percuma di val.town). Deploy sebagai **HTTP val**, salin URL `*.val.run` ke `window.DR_PROXY` di `js/config.js`, uji `<URL>/api/health`.
- Kad poster (rail, grid & beranda) seragam: lencana ONGOING (merah) / COMPLETED (hijau) kiri atas, kapsul gelap lutsinar "Ep N" di bawah poster (hanya jika ada data episod), tajuk maks 2 baris di bawah poster.

Aplikasi nonton donghua & anime sub Indonesia (HTML/CSS/JS murni, tanpa build). Sumber data: **SankaVollerei** — https://www.sankavollerei.web.id/anime/

## Perubahan v49 — Download langsung (lewat proxy Deno)
- Sumber **Oploverz** (Anime, `/anime/oploverz/{home,ongoing,completed,schedule,list,search/:query,anime/:slug,episode/:slug}`) dan **Donghua/Anichin** sudah terpasang sejak v44/v42: semua pautan `.mp4` / Odcdn / `.m3u8` dikutip dari stream **dan** senarai download (`collectDirectAny`), dinaikkan jadi "DONGRUN Server n" → Pemain Custom.
- Butang **Download** (halaman Tonton): fail langsung `.mp4` (kualiti tertinggi dulu; 1 pilihan saja → terus mula) dimuat turun lewat **`/api/dl`** di `proxy/deno-proxy.ts` (stream + `Content-Disposition: attachment` + Range) — tanpa tab baru, terus ke folder Download. Link Mega/Pdrain/Safelink tetap tersedia di bagian "Link lain" (tab baru). `.m3u8` tak bisa jadi fail → dilewati.
- **Wajib**: deploy `proxy/deno-proxy.ts` ke Deno Deploy dan isi `window.DR_PROXY` di `js/config.js`. Kalau kosong, Download jatuh ke tab baru.
- Diuji: `/api/dl` (200 + attachment, 206 Range, HTML ditolak) dan klik Download di pelayar (permintaan ke `/api/dl`, tanpa tab baru). **Belum diuji** pada API SankaVollerei & host Odcdn sebenar.

## Perubahan v48 — UI Tonton, Komentar & poster
- **Halaman Tonton**: bawah video → tajuk siri, "Episode N • status", sinopsis 2 baris + *Baca semua*, satu baris butang **Server • kualiti / Download / Report** (Server = pilihan asli peranti; kualiti tampil kalau URL memuatnya; Download = lembar bawah dari senarai download episod; Report = pilih sebab, disimpan lokal `dongrun:reports`). Tab Episode/Info dibuang; Auto Next & Sekat pop-up jadi kad suis. Daftar episod = bulatan mendatar (scroll kiri-kanan), episod aktif merah & dibawa ke tengah.
- **Komentar** (Tonton & tab Komentar di Detail, kunci per siri): penapis *Top Comment* (paling banyak suka → Developer → terbaru) / *Terbaru*, butang suka, nama + badge **Lv. n**. Level = 1 + (episod ditonton ÷ 5), maks 99, disimpan pada komen. Akaun Developer (Zamri) → badge emas **Lv. MAX • ✓ Developer** (peran tetap dari server, perlu login Cloudflare Pages).
- **Detail siri**: hero kini latar poster kabur + kad poster penuh nisbah 2:3 di depan (sama saiz dengan kad poster di senarai). Poster bukan 2:3 dipotong minimum (`object-fit:cover`), tidak lagi di-zoom sampai kepala/tepi hilang.
- Komentar & laporan masih lokal per peranti.

## Perubahan v47 — Animekuindo
- Sumber Anime tambahan **Animekuindo** (`/anime/animekuindo/{home,schedule,latest,popular,movie,search/:query,genres,detail/:slug}`), slug berawalan `kuindo~`, lewat `/sanka/animekuindo/*` (proxy tak perlu diubah).
- Tab baru: *Anime Baru*, *Anime Popular*, *Anime Movie*, *Genre Anime* (genre kini dari Animekuindo). Carian menggabungkan Donghua + Oploverz + Animekuindo. Tab *Anime* & Jadwal Anime jatuh ke Animekuindo kalau Oploverz gagal/kosong.
- Endpoint `episode` Animekuindo tak ada dalam senarai → dicoba `/episode/:slug` lalu `/watch/:slug`; path genre `/genre/:slug` & `/genres/:slug`. Bentuk JSON belum diuji pada API asli.

## Perubahan v46 — proxy luar (egress bukan Cloudflare)
- Cloudflare Pages/Workers keluar dari IP Cloudflare yang di-ban sumber, dan CORS langsung ditolak. Jalan keluarnya proxy yang **keluar dari IP lain**.
- `proxy/deno-proxy.ts`: satu fail untuk **Deno Deploy** (dash.deno.com → New Playground → tempel → Save & Deploy; tanpa GitHub/Vercel). Mengurus `/sanka/*`, `/api/img`, `/api/health`, dengan CORS.
- `js/config.js` → isi `window.DR_PROXY = "https://nama-kamu.deno.dev"`.
- Urutan API: proxy luar → `/sanka` (Cloudflare) → langsung. Urutan gambar: langsung → proxy luar → `/api/img` → weserv. Jalur yang berhasil diingat 6 jam.
- Cek proxy: `https://nama-kamu.deno.dev/api/health` → `sanka.status` harus 200.
- **Donghub** (`/anime/donghub/{home,latest,popular,movie,schedule,genre/:slug,detail/:slug,episode/:slug}`) jadi sumber Donghua tambahan: slug berawalan `hub~`, lewat `/sanka/donghub/*` (proxy tak perlu diubah). Tab baru: *Popular*, *Donghub*, *Genre Donghub*; tab *Movie* & Popular beranda kini live dari Donghub (cadangan: katalog lokal); *Terbaru* & Jadwal Donghua jatuh ke Donghub kalau `/donghua` gagal. Bentuk JSON Donghub belum diuji pada API asli.

## Perubahan v45 — panggilan langsung dari browser
- Sumber memblokir IP Cloudflare (403 "permanently banned"), jadi `js/api.js` kini memanggil **`https://www.sankavollerei.web.id/anime/...` langsung dari browser pengguna**; proxy `/sanka` jadi cadangan otomatis (kalau CORS/jaringan gagal atau 403). Jalur yang terakhir berhasil diingat 6 jam (`dr:origin2`).
- Poster: rantai tetap *langsung (tanpa Referer) → /api/img → weserv → detail → placeholder*, jadi gambar dimuat langsung dari sumbernya dulu.
- Konsekuensi: IP pengguna terlihat oleh SankaVollerei dan tak ada cache tepi bersama (setiap pengguna menghitung kuota anti-spam sendiri). Bagian ini hanya jalan kalau sumber mengirim header CORS; kalau tidak, data Donghua/Anime tak akan keluar.

## Perubahan v44 — Anime ke Oploverz
- Sumber Anime sekarang **SankaVollerei Oploverz**: `/anime/oploverz/{home, ongoing, completed, schedule, list, search/:query, anime/:slug, episode/:slug}` → di klien `/sanka/oploverz/...` (`ROOT.anime` & `PATHS.anime` di `js/api.js`). Proxy `_worker.js` / `netlify.toml` / `vercel.json` tak perlu diubah.
- Tab baru **Daftar Anime** (katalog A–Z dari `/list`) menggantikan "Genre Anime" (Oploverz tiada endpoint genre).
- Episod Anime lalu `Sanka.normWatch` yang sama dengan Donghua, jadi link .mp4/.m3u8 terus masuk Custom Player DongRun.
- Bentuk JSON Oploverz belum diuji pada API sebenar; kalau ada medan yang tak terbaca, tambah alias di blok `A` dalam `js/sanka.js`.

## Perubahan v43.1 — Cloudflare Pages
- `_worker.js`: proxy gambar menerima fail `application/octet-stream` (dikesan dari isi fail), mencuba dengan & tanpa Referer, cache tepi; proxy `/sanka/*` meneruskan User-Agent pelayar, mencuba ulang, dan **tidak meng-cache** balasan 200 yang sebenarnya halaman HTML / error JSON.
- `_routes.json` baru: hanya `/sanka/*`, `/auth/*`, `/api/*` yang memanggil Worker; fail statik (css/js/img) dilayan terus oleh Pages (tidak makan kuota 100k request/hari).
- `/api/health`: buka `https://dongrun.pages.dev/api/health` → kalau keluar JSON, Worker aktif; medan `sanka` menunjukkan sumber data terjangkau atau tidak. Tambah `?u=<url gambar>` untuk uji satu poster.
- Deploy: `_worker.js` & `_routes.json` mesti berada di **akar** folder output (bukan dalam sub-folder).

## Perubahan v42
- **Pemain DongRun untuk Server Utama**: pautan video langsung (.mp4 / .m3u8 / Odcdn / HLS tanpa sambungan) dikutip dari **mana-mana** bahagian respons episod — termasuk senarai download dan kunci yang tak dikenali, bukan hanya bahagian stream (`collectDirectAny` di `js/sanka.js`). Direct dari download disusun kualiti tertinggi dulu, maksimum 3. Semua direct dinaikkan jadi "DONGRUN Server 1" (DR) → pemain custom keluar, bukan VK / OK.ru. Host Odcdn sentiasa dikira direct (kecuali .html/.php/aset).
- **Nombor episod pendua dibuang**: "1" & "01", "2" & "02" … ditapis jadi satu butang, dipaparkan tanpa sifar di depan (1, 2, 3…) — `dedupeEpisodes` di `js/app.js` (guna di halaman Detail & Tonton, termasuk Next/Prev). Riwayat lama yang menyimpan slug "…-01" tetap dikenali (`alts`).
- **Lencana Anime**: tab "Anime" (ongoing) → semua poster lencana merah ONGOING; tab "Anime Tamat" → lencana hijau COMPLETED (status diset automatik di `liveList`, `js/api.js`, kerana API Anime tak hantar medan status). Rel "Anime Sedang Tayang" di beranda pun ikut.

## Perubahan v40
- Beranda: baris donghua & anime kembali jadi rail geser ke kanan (Hero Banner tetap di atas).
- Lencana merah sekata di semua poster: `EP n`, atau `ONGOING` / `HD` kalau tiada nombor episod.
- Pemain DongRun diutamakan: server video langsung (.mp4, .m3u8, Odcdn, link HLS tanpa sambungan, embed yang membawa fail di query) selalu paling atas; kalau gagal dimuat, otomatis pindah ke server berikutnya.

## Perubahan v38
- **Urutan season**: judul bersiri (Judul · Judul Season 2 · 3rd Season · S4 · Season III) dikelompokkan dan diurutkan Season 1 → 2 → 3 di semua senarai/rel (`seasonOrder` di `js/api.js`, lewat `dedupe`). Kelompok berada di posisi kemunculan pertama; judul lain tidak bergeser. Pengelompokan per halaman (daftar bertingkat halaman 20 judul).
- **Entri tanpa episode disembunyikan**: judul yang mengklaim "Episode N" tapi array episodenya kosong (mis. induk Apotheosis, 130 ep) tidak tampil lagi. Dua jalur: (1) `tools/export.js` menandai `noEp:true` di `data/donghua.json` (dicabut otomatis kalau episode muncul); (2) klien mencatat judul kosong di localStorage `dr:empty` (kedaluwarsa 3 hari) saat `/detail` dibuka atau dicek pelan di latar (maks 6–8 judul/tampilan, jeda 1,5 dtk). Judul Upcoming tidak pernah disembunyikan.
- **Beranda baru**: Hero Banner slider (1 / 5, tombol merah ▶ Tonton Sekarang) + semua bagian poster berupa **grid 4 lajur** (8 judul = 2 baris; jumlah dipotong ke kelipatan 4) dengan lencana merah EP n di penjuru atas, judul & "Episode N" di bawah. Warna tidak berubah.
- **Akan Tayang** pindah dari beranda ke halaman **Jadwal** (tab Donghua, di bawah daftar hari). `#/browse/upcoming` tetap bisa dibuka lewat "Lihat Semua".
- **Akun (Masuk / Daftar)** di tab Profile; tanpa akun tetap bisa menonton sebagai Tetamu. Akun "Zamri" = Owner/Developer: di Profile & Komentar muncul lencana emas **✓ Developer**.
  - Hanya jalan di **Cloudflare Pages** (`_worker.js`, rute `/auth/*`). Di Vercel/Netlify/hosting statik, halaman Masuk menampilkan "belum aktif" dan aplikasi tetap normal sebagai tetamu.
  - **Setup sekali** (Cloudflare → Pages → proyek → Settings): (1) *Bindings → KV namespace*: buat namespace, beri nama variabel **`DR_AUTH`**. (2) *Variables and Secrets → Secret*: **`AUTH_SECRET`** = teks acak ≥ 32 karakter; **`OWNER_PASS`** = password akun Zamri (pilih yang panjang & unik). Lalu deploy ulang. Password Owner **tidak ada di kode/zip**; ganti kapan saja lewat Secret. Tanpa `OWNER_PASS`, login Owner nonaktif.
  - Keamanan: password di-hash PBKDF2-SHA256 + salt (KV), token bertanda tangan HMAC (30 hari), username "Zamri"/admin/owner/developer dicadangkan (tak bisa didaftar), batas 20 percobaan / 10 menit / IP. Peran dibaca ulang dari server setiap aplikasi dibuka.
  - Batas: akun hanya untuk identitas & lencana. Watchlist/riwayat/komentar tetap tersimpan **lokal per perangkat** (belum sinkron antar perangkat; komentar belum terlihat pengguna lain).

## Setup (v35)
Tidak ada env variable. Browser **tidak pernah** memanggil SankaVollerei langsung: semua request `js/api.js` lewat proxy same-origin `/sanka/*` (IP pengguna tak terlihat anti-spam sumber; hasil di-cache di tepi). Menjalankan situs tanpa proxy (mis. `python -m http.server`) tidak akan memuat data live — pakai `wrangler pages dev .` / `netlify dev` / `vercel dev`. Proxy disediakan oleh:
- **Cloudflare Pages**: `_worker.js` (juga proxy gambar `/api/img`)
- **Netlify**: `netlify.toml` (redirect 200) · **Vercel**: `vercel.json` (rewrite)

Ganti alamat sumber di: `ORIGIN` di `_worker.js` (+ tujuan di `netlify.toml` / `vercel.json`). `ORIGINS` di `js/api.js` tetap `["/sanka"]`.

**Anti-spam / tools/export.js**: semua request antri dengan jeda 1.5–2 s (`REQ_DELAY_MIN` / `REQ_DELAY_MAX`, `CONCURRENCY=1`). Kalau API membalas "IP banned", skrip berhenti seketika dan menyimpan hasil sementara — jangan jalankan ulang sebelum ganti IP/tunggu. Cek array episode satu judul: `node tools/check-detail.js <slug>` atau `node tools/check-detail.js fail.json`.

## Endpoint API yang dipakai (v33)
**Donghua** (`/anime/donghua`): `/home/:page?` · `/ongoing/:page?` · `/completed/:page?` · `/latest/:page?` · `/schedule` · `/az-list/:huruf/:page?` · `/search/:kw/:page?` · `/detail/:slug` · `/episode/:slug` (stream + download). Belum dipakai UI: `/genres`, `/seasons/:year`.
**Anime** (`/anime`): path ada di `PATHS.anime` dalam `js/api.js` (calon dicoba berurutan: `/ongoing-anime/:p`, `/complete-anime/:p`, `/home`, `/search/:kw`, `/anime/:slug`, `/episode/:slug`). **Cocokkan dengan dokumentasi SankaVollerei kalau berbeda.**
Respons dibaca toleran oleh `js/sanka.js` (dipakai klien & `tools/export.js`); kalau ada endpoint yang memakai nama medan lain, tambah alias di blok `A` paling atas file itu.

<details><summary>Endpoint lama v32 (Anichin)</summary>

`/` (terbaru, `?s=kata` cari) · `/ongoing` · `/upcoming` · `/popular?period=all` · `/schedule` · `/detail?slug=` · `/watch?slug=`
</details>

## Data lokal (anti 502) — `data/donghua.json`
**v33:** file ini = katalog penuh hasil `tools/export.js` (semua judul A–Z, Tamat, Movie). Hanya item bertanda `"src":"sanka"` (atau `locked`) yang dipakai; slug lama v32 diabaikan. Terbaru / Ongoing / Tamat / A–Z / Jadwal / Detail / Episode diambil **live** dari API (cadangan: file ini + salinan terakhir yang berhasil). Movie & Akan Tayang hanya dari file ini (SankaVollerei tidak punya endpoint khusus), jadi kosong sampai workflow dijalankan.

```jsonc
{
  "episodeSlugTemplate": "",  // v33: kosong. Isi hanya kalau mau membuat slug episode dari episodeCount (mis. "{slug}-episode-{n}")
  "items": [{
    "slug": "apotheosis", "title": "Apotheosis", "image": "https://...", "type": "Donghua",
    "status": "Ongoing",            // Ongoing | Upcoming  (menentukan tab)
    "latestEpisode": "105",         // lencana EP
    "episodeCount": 105,            // membuat daftar episode 1..105 otomatis
    "popular": 2,                   // urutan di halaman Populer (kosongkan kalau tidak populer)
    "genres": ["Action"], "synopsis": "...",
    "locked": false,                // true = tidak ditimpa tools/export.js
    "episodes": [                   // opsional: isi manual (menimpa episodeCount)
      { "episode": 1, "slug": "opsional", "streams": ["https://link-embed-1", "https://link-embed-2"] }
    ]
  }],
  "schedule": { "Wednesday": [{ "slug": "apotheosis", "time": "20:00", "episode": "106" }] }
}
```
- Video: kalau episode punya `streams`, itu yang diputar (tidak memanggil API). Kalau tidak, dipanggil `/watch?slug=<slug episode>`.
- Update otomatis tanpa menghapus isian manual: `node tools/export.js` (Node 18+) — lihat bagian **GitHub Actions** di bawah. Judul yang sudah ada tidak pernah dihapus; title/type/status/latestEpisode diperbarui dari API, poster & jumlah episode dari `/detail` (kecuali `locked`).
- Setelah edit file, commit/deploy ulang. Browser selalu cek versi terbaru file (no-cache).

## Struktur
```
index.html  css/style.css  js/{api,store,render,app}.js  data/donghua.json  tools/export.js
api/img.js  vercel.json   netlify/functions/img.js  netlify.toml  .github/workflows/update-donghua.yml
```

## Poster & episode otomatis (v30)
Judul tanpa `image`/`episodeCount` di `data/donghua.json` diisi otomatis dari `/detail?slug=` (poster, nomor episode terakhir, genre, sinopsis). Hasilnya diringkas ke localStorage (`dr:meta`), jadi kunjungan berikutnya langsung tampil. Permintaan `/detail` dibatasi 4 serentak. Home memuat 12 judul di latar tiap dibuka. Beranda menampilkan "Rekomendasi Acak" (tombol Acak) dan "Sedang Tayang" dalam urutan acak.

## Pemain custom (js/player.js)
Sumber langsung (`.m3u8` / `.mp4` / `.webm`) diputar dengan Artplayer + hls.js dan overlay kontrol sendiri (judul, kunci, fit/zoom, fullscreen, bar kecerahan & volume, prev/play/next, bar merah, kualitas, kecepatan 1x/1.5x/2x). Sumber embed (Dailymotion dll.) tetap lewat iframe karena kontrolnya tidak bisa diubah dari luar. Isi `streams` di `data/donghua.json` dengan link langsung untuk memakai pemain ini.

## Baru di v31
- **Layar penuh paksa landscape** (`js/player.js`): tombol kotak kanan atas memanggil Fullscreen API pada pemain, lalu `screen.orientation.lock("landscape")` (Android/Chrome). iPhone tidak punya Fullscreen API untuk elemen, jadi dipakai layar penuh semu + pemain diputar 90° otomatis kalau telepon masih portrait (gestur/bar tetap benar). Esc / tombol kembali keluar dari layar penuh dan membuka kunci orientasi.
- **Jadwal penuh Senin–Minggu** (`js/api.js`): jadwal di `data/donghua.json` dipakai per hari; hari yang kosong ditarik dari `/schedule` (poster dilengkapi dari katalog lokal, urut jam, tanpa duplikat). Kalau `/schedule` memang tidak punya hari tertentu, hari itu tetap kosong.
- **Katalog Movie & Tamat** (`tools/export.js`): `/all` dan `/completed` juga ditarik dengan `?provider=animexin` dan `?provider=donghive` (env `PROVIDERS`, kosongkan untuk mematikan). Judul dari provider diberi field `provider`, dipakai saat memanggil `/detail` dan `/watch`. Judul yang ada di sumber utama tidak ditandai provider. Ringkasan run menampilkan jumlah Movie dan jumlah dari provider.

## Baru di v32
- **Provider dimatikan** (`tools/export.js`): `animexin`/`donghive` memberi poster kembar, jadi `PROVIDERS` kini kosong secara lalai (hidupkan lagi: `PROVIDERS=animexin,donghive`). Judul yang mengandungi "shortlink" / "cara melewati" dibuang saat tarik, dari data lama, dan juga disembunyikan di klien (`js/api.js`). Sisa judul provider dari run v31: jalankan workflow sekali dengan **purge_provider** (atau `PURGE_PROVIDER=1`) — item `locked` tidak disentuh.
- **Jadwal tidak menggantung** (`js/api.js`): `/schedule` dibatasi 5 detik, 1 percobaan. Kalau gagal, jadwal lokal tetap tampil + catatan "Jadwal tambahan gagal dimuat".
- **Chip Movie** di Jelajah (`#/browse/movie`): judul bertipe Movie dari data lokal, 20 per halaman.
- **Tombol "Buka di Tab Baru"** di tengah pemutar kalau semua server episode berhost Anichin (diblokir 403 di iframe; ada tautan kecil "Coba putar di sini"). Browser tidak bisa mendeteksi 403 iframe, jadi ini berdasarkan nama host: ubah regex `BLOCKED_EMBED` di `js/app.js` kalau host-nya lain.

## Catatan
- Server video: `custom_player` diutamakan, lalu `url`. Pilih server lain lewat dropdown di halaman nonton.
- Fokus: Terbaru, Sedang Tayang, Akan Tayang, Populer, Jadwal & Pencarian. Hiatus/genre/studio/season sengaja dibuang (gambar kembar dari sumber asal). Tamat kini ada, diisi lewat `tools/export.js`.
- Watchlist, riwayat, pengingat, komentar & profil disimpan lokal di browser (`js/store.js`).
- Versi YouTube + Plyr + cache Supabase ada di `DongRun_v21.zip`.

## GitHub Actions — isi katalog otomatis (`.github/workflows/update-donghua.yml`)
Upload repo ke GitHub (zip harus diekstrak dulu; folder `.github` ikut), lalu: tab **Actions → Update Donghua → Run workflow**.
`tools/export.js` menarik berurutan `/all` → `/completed` → `/` → `/upcoming` → `/ongoing` (yang belakangan menang bila slug sama; `/all` & `/completed` dihalaman otomatis sampai habis), lalu `/detail?slug=` per judul untuk **poster asli** dan **jumlah episode**. Hasil di-commit ke `data/donghua.json` (Netlify/Vercel redeploy sendiri).
- Larian pertama banyak judul → bisa lama. Skrip berhenti rapi setelah 45 menit, menyimpan, dan **bisa disambung** dengan Run lagi (judul yang sudah punya `detailAt` dilewati; hanya yang Ongoing diperbarui tiap larian).
- Input saat Run: `refresh_all` (tarik ulang SEMUA poster/episode), `detail_max` (batas judul /detail per larian).
- Penanda yang ditulis skrip: `detailAt` (tanggal /detail terakhir), `epAuto` (episodeCount diisi skrip, boleh diperbarui). `episodeCount` yang kamu isi sendiri tidak pernah ditimpa. `"locked": true` = item tidak disentuh sama sekali.
- Poster dari senarai hanya mengisi yang kosong; poster asli dari `/detail` menggantikan gambar thumbnail episode.
- Ringkasan hasil (jumlah ongoing/completed, yang gagal) muncul di halaman run. Run merah + pesan 403/429 = API menyekat IP GitHub; jalankan `node tools/export.js` dari komputer/Termux.
- Jadwal otomatis harian: buang `#` pada blok `schedule` di file workflow.
- Tab **Tamat** (Jelajah → Tamat, dan rail "Donghua Tamat" di Home) menampilkan judul berstatus Completed/Tamat dari `data/donghua.json`, 20 per halaman. Hanya data lokal (tanpa panggilan API), jadi kosong sampai workflow dijalankan.

## Baru di v33
- **Sumber utama → SankaVollerei** (`js/api.js`, `js/sanka.js`, `tools/export.js`, `_worker.js`). Penormal respons toleran dipakai bersama klien & export. Jadwal diambil terus dari `/schedule` (lokal hanya cadangan).
- **tools/export.js**: tarik `/az-list` (0-9 + A–Z, dihalaman sampai habis) + `/completed` + `/latest` + `/ongoing` + `/schedule`, lalu `/detail` per judul (poster, jumlah episod, status, jenis → Movie). Judul lama tanpa `src` dibuang pada larian pertama (kecuali `locked`). Jalankan: Actions → Update Donghua → Run workflow, atau `node tools/export.js`. Uji cepat: `LETTERS=A,B DETAIL_MAX=10 node tools/export.js`.
- **Jelajah**: tab baru **A–Z** (`#/az/:huruf/:page`), **Anime** dan **Anime Tamat**; tab Akan Tayang dibuang (API tidak punya). Semua tab berhalaman.
- **Anime** satu app dengan Donghua: rel "Anime Sedang Tayang" di Home, carian gabungan Donghua + Anime, detail & nonton memakai pemain yang sama. Slug anime berawalan `anime~` (mis. `#/anime/anime~naruto`) supaya route tahu sumbernya.
- **Download**: tautan download dari `/episode/:slug` tampil di tab Info halaman nonton (dikelompokkan per kualitas).
- **Pemain custom**: bar kecerahan, volume & tombol kunci hilang otomatis 2 detik tanpa sentuhan (`IDLE` di `js/player.js`). Saat main semua kontrol hilang; saat pause bar tepi + kunci hilang, play & progres tetap. Sentuh layar untuk memunculkan lagi.
- **BLOCKED_EMBED** (`js/app.js`) kini `/anichin|nunadrama/i`; server berhost itu juga dipindah ke urutan belakang daftar server.

## Baru di v34
- **Episode detail tak lagi bergantung pada satu nama medan** (`findEpisodes` di `js/sanka.js`): cuba kunci seperti episodes/episode_list/episodeList/eps/chapters (juga yang dibungkus objek `{list:[...]}`), lalu cadangan: array terbesar yang isinya nampak seperti episod. Kalau tetap kosong, konsol browser mencetak `[DongRun] /detail/<slug> tanpa episode. Struktur: {...}` — tempel itu untuk tambah alias.
- **Deduplikasi judul** (`dedupe` di `js/api.js`): judul sama setelah dinormalkan (huruf kecil, tanpa tanda baca) hanya tampil sekali di semua senarai, jadwal & carian; yang dipertahankan = yang punya poster, lalu episode terbaru lebih besar.

## v36 — server Anime diputar di dalam app
- **Peringkat server** (`Sanka.rankStream` di `js/sanka.js`): fail langsung (.m3u8/.mp4/odcdn) → host embed yang dikenal (Mega, Pdrain, OK.ru, Dailymotion, StreamWish, Filemoon, …) → lain-lain → host yang menolak iframe (**desustream**, anichin, nunadrama) paling belakang. Server utama "DR" tak akan desustream selagi ada alternatif.
- Pautan `mega.nz/file/…` otomatis ditukar ke `mega.nz/embed/…` (versi file tidak boleh di-iframe).
- `/api/frameok?u=…` (di `_worker.js`, `api/frameok.js`, `netlify/functions/frameok.js`) membaca `X-Frame-Options` / `frame-ancestors` dari sisi server; server yang menolak iframe dibuang dari senarai bila ada pilihan lain. Kalau endpoint gagal, server dianggap boleh (tidak dibuang).
- Menu server kini bernama (DR · Mega, Pdrain, Odcdn, …). Tambah host terlarang di `BAD_EMBED` (`js/sanka.js`) dan `BLOCKED_EMBED` (`js/app.js`); host baik di `GOOD_HOSTS`.

## v37 — katalog Anime lengkap
- **Anime** & **Anime Tamat** (`#/browse/anime`, `#/browse/anime-completed`): halaman 1, 2, 3 … dimuat otomatis ketika mendekati bawah + tombol "Muat Lebih Banyak" (`infiniteList` di `js/app.js`). Berhenti bila halaman kosong / `hasNext:false` / 3 halaman berturut hanya berisi judul sudah tampil. Kalau satu halaman gagal, auto-load berhenti (tidak menembak API berulang) dan menunggu tombol ditekan.
- **Bentuk halaman API tidak dijamin** → `PATHS.anime` mencoba `/complete-anime/2` lalu `/complete-anime?page=2` (ongoing sama). Calon yang ternyata mengabaikan nomor halaman (mengulang halaman 1) dilewati otomatis (`liveList` di `js/api.js`).
- **Genre Anime** (`#/genre-anime`, `#/genre-anime/:slug`): chip genre dari `/genre` (cadangan: 35 genre bawaan kalau gagal), katalog per genre dengan auto-load. Path dicoba: `/genre/:slug?page=N`, `/genre/:slug/N`.
- **Jadwal Anime** (`#/schedule?s=anime`): halaman Jadwal kini punya pilihan Donghua | Anime; anime memakai `/schedule` root Anime.
- Kalau ada endpoint yang ternyata beda bentuk, ubah `PATHS.anime` (`genres`, `genre`, `ongoing`, `completed`, `schedule`) di `js/api.js`.
