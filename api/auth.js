// Vercel function: akaun, Level, komen & leaderboard → Upstash Redis
const crypto = require("crypto");
const E = process.env;
const URL_ = E.KV_REST_API_URL || E.UPSTASH_REDIS_REST_URL;
const TOK = E.KV_REST_API_TOKEN || E.UPSTASH_REDIS_REST_TOKEN;
const RESERVED = ["zamri", "admin", "administrator", "owner", "developer", "dev", "dongrun", "moderator", "staff", "support", "system"];

async function db(...cmd) {
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: "Bearer " + TOK }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const sign = (s) => crypto.createHmac("sha256", E.AUTH_SECRET).update(s).digest("base64url");
const eq = (a, b) => { const h = (x) => crypto.createHash("sha256").update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const hash = (p, salt) => crypto.scryptSync(p, salt, 32).toString("base64url");
function session(name, role) {
  const body = Buffer.from(JSON.stringify({ n: name, r: role, exp: Date.now() + 30 * 864e5 })).toString("base64url");
  return { ok: true, name, role, token: body + "." + sign(body) };
}
function who(req) {
  const [body, sig] = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").split(".");
  if (!body || !sig || !eq(sig, sign(body))) return null;
  const j = JSON.parse(Buffer.from(body, "base64url"));
  return j.exp > Date.now() ? j : null;
}
const level = async (low) => 1 + (await db("SCARD", "seen:" + low));

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const out = (o, s = 200) => res.status(s).json(o);
  const fail = (message, s = 400) => out({ ok: false, message }, s);
  if (!URL_ || !TOK || !E.AUTH_SECRET) return fail("Server belum dikonfigurasi (Upstash / AUTH_SECRET).", 503);
  try {
    const p = req.query.p, b = req.body || {}, me = who(req);
    const low = me && me.n.toLowerCase();

    if (p === "me") return me ? out({ ok: true, name: me.n, role: me.r }) : fail("Sesi habis, silakan masuk lagi.", 401);

    if (p === "leaderboard") {
      const z = await db("ZRANGE", "lb", 0, 9, "REV", "WITHSCORES"), top = [];
      for (let i = 0; i < z.length; i += 2) top.push({ name: (await db("HGET", "disp", z[i])) || (await db("HGET", "names", z[i])) || z[i], level: +z[i + 1] });
      return out({ ok: true, top });
    }

    if (p === "comments" && req.method === "GET") {
      const slug = String(req.query.slug || "").slice(0, 200);
      const list = (await db("LRANGE", "c:" + slug, 0, 49)).map((x) => JSON.parse(x));
      const devName = (await db("HGET", "disp", "zamri")) || "DONGRUNMU";
      for (const c of list) {
        if (c.role === "dev") c.name = devName;
        c.likes = await db("SCARD", "like:" + slug + ":" + c.t);
        c.liked = !!low && !!(await db("SISMEMBER", "like:" + slug + ":" + c.t, low));
      }
      return out({ ok: true, list });
    }
    if (req.method !== "POST") return fail("Not found", 404);

    if (p === "login" || p === "register") {
      const name = String(b.username || "").trim(), pass = String(b.password || ""), n = name.toLowerCase();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return fail("Username 3–20 karakter: huruf, angka, atau _.");
      if (pass.length < 8 || pass.length > 128) return fail("Password minimal 8 karakter.");
      const rl = "rl:" + String(req.headers["x-forwarded-for"] || "x").split(",")[0];
      const tries = await db("INCR", rl);
      if (tries === 1) await db("EXPIRE", rl, 600);
      if (tries > 20) return fail("Terlalu banyak percobaan. Coba lagi dalam 10 menit.", 429);

      if (p === "login") {
        if (n === "zamri") return E.OWNER_PASS && eq(pass, E.OWNER_PASS) ? out(session("Zamri", "dev")) : fail("Username atau password salah.", 401);
        const u = JSON.parse((await db("GET", "u:" + n)) || "null");
        if (!u || !eq(hash(pass, u.salt), u.hash)) return fail("Username atau password salah.", 401);
        return out(session(u.name, "user"));
      }
      if (RESERVED.includes(n)) return fail("Username ini dicadangkan.", 409);
      const salt = crypto.randomBytes(16).toString("base64url");
      if (!(await db("SET", "u:" + n, JSON.stringify({ name, salt, hash: hash(pass, salt), created: Date.now() }), "NX"))) return fail("Username sudah dipakai.", 409);
      await db("HSET", "names", n, name);
      await db("ZADD", "lb", 1, n);
      return out(session(name, "user"));
    }

    if (!me) return fail("Masuk dulu.", 401);

    if (p === "progress") {
      const eps = (Array.isArray(b.episodes) ? b.episodes : []).filter((x) => typeof x === "string" && x && x.length <= 200);
      // import sekali (riwayat lama, maks 500), selepas itu maks 1 episod seminit
      if (eps.length) {
        if (await db("SET", "imp:" + low, 1, "NX")) await db("SADD", "seen:" + low, ...eps.slice(-500));
        else {
          const last = eps[eps.length - 1];
          if (!(await db("SISMEMBER", "seen:" + low, last)) && (await db("SET", "cd:" + low, 1, "NX", "EX", 60))) await db("SADD", "seen:" + low, last);
        }
      }
      const lv = await level(low);
      if (me.r !== "dev") await db("ZADD", "lb", lv, low);
      return out({ ok: true, level: lv });
    }

    if (p === "profile") {
      const d = String(b.display || "").trim().slice(0, 24), dl = d.toLowerCase();
      if (!d) { await db("HDEL", "disp", low); return out({ ok: true }); }
      if (me.r !== "dev" && dl !== low && (RESERVED.includes(dl) || dl === "dongrunmu" || (await db("GET", "u:" + dl)))) return fail("Nama ini tidak boleh digunakan.", 409);
      await db("HSET", "disp", low, d);
      return out({ ok: true });
    }

    const slug = String(b.slug || "").slice(0, 200);
    if (p === "comments") {
      const text = String(b.text || "").trim().slice(0, 300);
      if (!slug || !text) return fail("Komentar kosong.");
      if (!(await db("SET", "ccd:" + low, 1, "NX", "EX", 10))) return fail("Tunggu sebentar sebelum komen lagi.", 429);
      const c = { name: (await db("HGET", "disp", low)) || (me.r === "dev" ? "DONGRUNMU" : me.n), role: me.r === "dev" ? "dev" : "", lv: await level(low), ep: String(b.ep || "").slice(0, 20), text, t: Date.now() };
      await db("LPUSH", "c:" + slug, JSON.stringify(c));
      await db("LTRIM", "c:" + slug, 0, 49);
      return out({ ok: true });
    }
    if (p === "like") {
      const k = "like:" + slug + ":" + Number(b.t);
      if (!(await db("SREM", k, low))) await db("SADD", k, low);
      return out({ ok: true });
    }
    return fail("Not found", 404);
  } catch (e) {
    return fail("Ralat server. Cuba lagi.", 500);
  }
};
