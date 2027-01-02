/*
 * EmbOS API — Cloudflare Pages Function, data in D1 (binding DB).
 *
 *   GET  /api/me                 → who is signed in, and that the cloud is working
 *   GET  /api/data               → every live entry and every settings part, plus the latest change number
 *   GET  /api/changes?since=N    → entries / settings changed after change number N (deleted entries included)
 *   POST /api/sync  {ops:[…]}    → save up to MAX_OPS changes; each one is checked against the version the
 *                                  device last saw, so two people never silently overwrite each other
 *
 * Sign-in: OPEN_ACCESS = "1" (wrangler.toml) switches sign-in off — anyone with the address can use the app
 * (owner's choice, 23 Nov 2026). Otherwise Cloudflare Access sits in front of the whole site. This function also checks the
 * Access token itself (ACCESS_TEAM_DOMAIN + ACCESS_AUD), so the data stays closed even if Access is switched
 * off by mistake. Without those settings it only answers on localhost (local testing).
 */

const MAX_OPS = 10;                 // keeps every request well under D1's per-request query limit
const SETTING_KEYS = ["operators", "salary", "rateHistory", "staff", "attendance", "extraPay", "holidays", "advances", "machines"];
const SHIFTS = ["Day", "Night"];

// ---------------------------------------------------------------------------
// Responses
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

// ---------------------------------------------------------------------------
// Sign-in (Cloudflare Access JWT, RS256)
let jwksCache = { at: 0, keys: [] };

const b64urlToBytes = (s) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const b64urlToJson = (s) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function accessKeys(team) {
  if (Date.now() - jwksCache.at < 10 * 60 * 1000 && jwksCache.keys.length) return jwksCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("Could not load Cloudflare Access keys");
  const { keys } = await res.json();
  jwksCache = { at: Date.now(), keys: keys || [] };
  return jwksCache.keys;
}

function readCookie(request, name) {
  const c = request.headers.get("cookie") || "";
  const m = c.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? decodeURIComponent(m[1]) : null;
}

async function verifyAccess(request, env) {
  const token = request.headers.get("cf-access-jwt-assertion") || readCookie(request, "CF_Authorization");
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const header = b64urlToJson(parts[0]);
  const payload = b64urlToJson(parts[1]);
  const keys = await accessKeys(env.ACCESS_TEAM_DOMAIN);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk || header.alg !== "RS256") return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!ok) return null;
  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (payload.exp && payload.exp < now) return null;
  if (payload.iss && payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) return null;
  return payload.email || payload.sub || "signed-in user";
}

async function whoIs(request, env) {
  const host = new URL(request.url).hostname;
  const local = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  if (env.OPEN_ACCESS === "1") return { user: "anyone" };
  if (env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD) {
    const user = await verifyAccess(request, env);
    if (user) return { user };
    if (!local) return { error: json({ error: "Please sign in again." }, 401) };
  }
  if (local) return { user: request.headers.get("x-test-user") || "local" };
  return { error: json({ error: "Sign-in is not set up yet (ACCESS_TEAM_DOMAIN / ACCESS_AUD)." }, 503) };
}

// ---------------------------------------------------------------------------
// Data
const parse = (s, fallback = null) => { try { return JSON.parse(s); } catch { return fallback; } };

function entryOut(row) {
  return { id: row.id, version: row.version, deleted: !!row.deleted, data: row.deleted ? null : parse(row.data) };
}

function checkEntry(d) {
  if (!d || typeof d !== "object") return "Entry is missing.";
  if (!Number.isInteger(d.machine) || d.machine < 1 || d.machine > 99) return "Machine must be a number.";
  if (typeof d.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return "Date must look like 2026-06-01.";
  if (!SHIFTS.includes(d.shift)) return "Shift must be Day or Night.";
  if (!Array.isArray(d.ops)) return "Operators list is missing.";
  return null;
}

async function nextSeq(db) {
  const row = await db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'seq' RETURNING value").first();
  return row.value;
}

async function currentEntry(db, id, d) {
  let row = await db.prepare("SELECT id, version, deleted, data FROM entries WHERE id = ?").bind(id).first();
  if ((!row || row.deleted) && d) {
    const slot = await db.prepare("SELECT id, version, deleted, data FROM entries WHERE machine = ? AND date = ? AND shift = ? AND deleted = 0")
      .bind(d.machine, d.date, d.shift).first();
    if (slot && slot.id !== id) return { ...entryOut(slot), slotTaken: true };
  }
  return row ? entryOut(row) : { id, version: 0, deleted: true, data: null };
}

async function applyEntry(db, op, seq, user, now) {
  const { id, baseVersion } = op;
  if (typeof id !== "string" || !id || id.length > 64) return { ok: false, error: "Bad entry id." };
  const d = op.data;
  if (d === null) {
    // delete
    const r = await db.prepare("UPDATE entries SET deleted = 1, version = version + 1, seq = ?, updated_at = ?, updated_by = ? WHERE id = ? AND version = ? AND deleted = 0")
      .bind(seq, now, user, id, baseVersion ?? -1).run();
    if (r.meta.changes) return { ok: true, version: (baseVersion ?? 0) + 1 };
    const cur = await currentEntry(db, id, null);
    if (cur.deleted) return { ok: true, version: cur.version, alreadyGone: true };
    return { ok: false, conflict: true, current: cur };
  }
  const bad = checkEntry(d);
  if (bad) return { ok: false, error: bad };
  const data = JSON.stringify({ ...d, id });
  try {
    if (baseVersion == null) {
      await db.prepare("INSERT INTO entries (id, machine, date, shift, data, version, deleted, seq, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?, ?)")
        .bind(id, d.machine, d.date, d.shift, data, seq, now, user).run();
      return { ok: true, version: 1 };
    }
    const r = await db.prepare("UPDATE entries SET machine = ?, date = ?, shift = ?, data = ?, deleted = 0, version = version + 1, seq = ?, updated_at = ?, updated_by = ? WHERE id = ? AND version = ?")
      .bind(d.machine, d.date, d.shift, data, seq, now, user, id, baseVersion).run();
    if (r.meta.changes) return { ok: true, version: baseVersion + 1 };
  } catch (e) {
    if (!/UNIQUE|constraint/i.test(String(e && e.message))) throw e;
  }
  return { ok: false, conflict: true, current: await currentEntry(db, id, d) };
}

async function applySetting(db, op, seq, user, now) {
  const { key, baseVersion } = op;
  if (!SETTING_KEYS.includes(key)) return { ok: false, error: "Unknown setting." };
  const value = JSON.stringify(op.value === undefined ? null : op.value);
  try {
    if (baseVersion == null) {
      await db.prepare("INSERT INTO settings (key, value, version, seq, updated_at, updated_by) VALUES (?, ?, 1, ?, ?, ?)")
        .bind(key, value, seq, now, user).run();
      return { ok: true, version: 1 };
    }
    const r = await db.prepare("UPDATE settings SET value = ?, version = version + 1, seq = ?, updated_at = ?, updated_by = ? WHERE key = ? AND version = ?")
      .bind(value, seq, now, user, key, baseVersion).run();
    if (r.meta.changes) return { ok: true, version: baseVersion + 1 };
  } catch (e) {
    if (!/UNIQUE|constraint/i.test(String(e && e.message))) throw e;
  }
  const row = await db.prepare("SELECT key, value, version FROM settings WHERE key = ?").bind(key).first();
  return { ok: false, conflict: true, current: row ? { key, version: row.version, value: parse(row.value) } : { key, version: 0, value: null } };
}

async function readAll(db, since) {
  const ent = since == null
    ? await db.prepare("SELECT id, version, deleted, data FROM entries WHERE deleted = 0").all()
    : await db.prepare("SELECT id, version, deleted, data FROM entries WHERE seq > ?").bind(since).all();
  const set = since == null
    ? await db.prepare("SELECT key, value, version FROM settings").all()
    : await db.prepare("SELECT key, value, version FROM settings WHERE seq > ?").bind(since).all();
  const meta = await db.prepare("SELECT value FROM meta WHERE key = 'seq'").first();
  return {
    seq: meta ? meta.value : 0,
    entries: ent.results.map(entryOut),
    settings: Object.fromEntries(set.results.map((r) => [r.key, { version: r.version, value: parse(r.value) }])),
  };
}

// ---------------------------------------------------------------------------
export async function onRequest({ request, env, params }) {
  try {
    if (!env.DB) return json({ error: "Database is not connected (binding DB)." }, 503);
    const who = await whoIs(request, env);
    if (who.error) return who.error;
    const user = who.user;
    const path = (Array.isArray(params.path) ? params.path : [params.path]).filter(Boolean).join("/");
    const method = request.method;

    if (method === "GET" && path === "me") return json({ ok: true, user, cloud: true });

    if (method === "GET" && path === "data") return json(await readAll(env.DB, null));

    if (method === "GET" && path === "changes") {
      const since = Number(new URL(request.url).searchParams.get("since"));
      if (!Number.isFinite(since) || since < 0) return json({ error: "since must be a number." }, 400);
      return json(await readAll(env.DB, Math.floor(since)));
    }

    if (method === "POST" && path === "sync") {
      const body = await request.json().catch(() => null);
      const ops = body && Array.isArray(body.ops) ? body.ops : null;
      if (!ops) return json({ error: "ops must be a list." }, 400);
      if (ops.length > MAX_OPS) return json({ error: `Send at most ${MAX_OPS} changes at a time.` }, 413);
      if (!ops.length) return json({ seq: (await readAll(env.DB, Number.MAX_SAFE_INTEGER)).seq, results: [] });
      const seq = await nextSeq(env.DB);
      const now = new Date().toISOString();
      const results = [];
      for (const op of ops) {
        if (op && op.type === "entry") results.push(await applyEntry(env.DB, op, seq, user, now));
        else if (op && op.type === "setting") results.push(await applySetting(env.DB, op, seq, user, now));
        else results.push({ ok: false, error: "Unknown change type." });
      }
      return json({ seq, results });
    }

    return json({ error: "Not found." }, 404);
  } catch (e) {
    return json({ error: "Server error: " + (e && e.message ? e.message : String(e)) }, 500);
  }
}
