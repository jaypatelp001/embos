// Run: start the test server first (see package.json "test:api"), then  node tests/api.test.js
// Tests the online database (Cloudflare Pages Function + D1, local copy) and the app's sync code with
// several simulated devices, each with its own browser storage.
"use strict";
const fs = require("fs");
const path = require("path");
const { webcrypto } = require("crypto");

const BASE = process.env.API_BASE || "http://localhost:8789";
const Engine = require("../js/engine.js");
const Store = require("../js/store.js");
const SYNC_SRC = fs.readFileSync(path.join(__dirname, "../js/sync.js"), "utf8");
const seedBox = {};
new Function("window", fs.readFileSync(path.join(__dirname, "../js/seed-june-2026.js"), "utf8"))(seedBox);

const results = [];
let section = "";
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, got, want) {
  const ok = eq(got, want);
  results.push({ section, name, ok, detail: ok ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}` });
}

// ---------------------------------------------------------------------------
// A simulated device: its own localStorage, its own online/offline switch, its own copy of the sync code.
function device(name, opts = {}) {
  const mem = opts.mem || {};
  const localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const dev = { name, mem, online: true, toasts: [], changes: 0, confirmAnswer: opts.confirm ?? true, staticHost: !!opts.staticHost };
  const fakeFetch = async (url, o = {}) => {
    if (!dev.online) throw new TypeError("Failed to fetch");
    if (dev.staticHost) return new Response("<!doctype html><h1>Not found</h1>", { status: 404, headers: { "content-type": "text/html" } });
    return fetch(BASE + url, { method: o.method || "GET", body: o.body, headers: { ...(o.headers || {}), "x-test-user": name } });
  };
  const win = { Store: { save: (st) => { localStorage.setItem(Store.KEY, JSON.stringify(st)); return true; }, ensureShape: Store.ensureShape }, addEventListener() {} };
  const doc = { visibilityState: "visible", addEventListener() {} };
  const quietTimeout = (fn, ms) => (ms >= 5000 ? 0 : setTimeout(fn, ms)); // retries are run by hand in the tests
  const quietClear = (id) => { if (id) clearTimeout(id); };
  new Function("window", "document", "localStorage", "fetch", "setTimeout", "clearTimeout", "setInterval", "clearInterval", SYNC_SRC)(
    win, doc, localStorage, fakeFetch, quietTimeout, quietClear, () => 0, () => {});
  dev.Sync = win.Sync;
  const cached = mem[Store.KEY] ? JSON.parse(mem[Store.KEY]) : null;
  dev.state = Store.ensureShape(cached || opts.state || Store.emptyState());
  dev.hooks = {
    onChange: () => { dev.changes++; },
    onStatus: () => {},
    toast: (m) => dev.toasts.push(m),
    confirm: () => dev.confirmAnswer,
  };
  dev.init = () => dev.Sync.init(dev.state, dev.hooks);
  dev.find = (machine, date, shift) => dev.state.entries.find((e) => e.machine === machine && e.date === date && e.shift === shift);
  dev.lastToast = () => dev.toasts[dev.toasts.length - 1] || "";
  return dev;
}
const entry = (machine, date, shift, stitch, mode, ops) => ({ id: Store.uid(), machine, date, shift, stitch, mode, ops, pf: null, sf: null, ps: null, run: null, dno: null, notes: null });
const server = async () => (await fetch(BASE + "/api/data")).json();
const serverEntry = async (machine, date, shift) => (await server()).entries.find((e) => e.data.machine === machine && e.data.date === date && e.data.shift === shift);
const api = async (p, o) => { const r = await fetch(BASE + "/api/" + p, o); return { status: r.status, body: await r.json().catch(() => null) }; };

(async () => {
  const start = await server();
  if (start.entries.length || Object.keys(start.settings).length) {
    console.log("The test database is not empty. Run: npm run test:api (it empties the test database first).");
    process.exit(1);
  }

  // -------------------------------------------------------------------------
  section = "1. First device uploads the data it already had";
  const local = Store.emptyState();
  local.operators = ["RAMU", "SHYAM"];
  local.entries = [entry(1, "2030-01-01", "Day", 520432, "Fixed", ["RAMU"]), entry(1, "2030-01-01", "Night", 422019, "Stitch", ["SHYAM"]), entry(2, "2030-01-02", "Day", 460053, "Fixed", ["RAMU", "SHYAM"])];
  local.rateHistory = [{ from: "2030-01", rates: Engine.normalizeRates(Engine.DEFAULT_RATES) }];
  const A = device("owner", { state: local, confirm: true });
  check("Mode is online", await A.init(), "cloud");
  let s = await server();
  check("Server got the 3 entries", s.entries.length, 3);
  check("Server got operators, rates, staff", ["operators", "rateHistory", "staff"].every((k) => s.settings[k]), true);
  check("Nothing waiting on device A", A.Sync.pendingCount(), 0);
  check("Status: online, all saved", A.Sync.status.kind, "ok");
  check("Signed-in name is passed to the server", A.Sync.user, "owner");

  // -------------------------------------------------------------------------
  section = "2. A new device sees the same data";
  const B = device("supervisor");
  await B.init();
  check("B has the 3 entries", B.state.entries.length, 3);
  check("B has the same operators", B.state.operators, ["RAMU", "SHYAM"]);
  check("B has the same rate history", B.state.rateHistory.length, 1);
  check("B has the staff list", B.state.staff.supervisors.length, 9);
  check("B's bonus for 1 Jan Day = A's", Store.bonus(B.state, B.find(1, "2030-01-01", "Day")).bonus, Store.bonus(A.state, A.find(1, "2030-01-01", "Day")).bonus);
  const C = device("third", { confirm: false });
  await C.init();
  check("A third device (said Cancel to nothing) also sees 3 entries", C.state.entries.length, 3);

  // -------------------------------------------------------------------------
  section = "3. A change on one device reaches the others";
  A.find(1, "2030-01-01", "Day").stitch = 600000;
  await A.Sync.push();
  check("Server has the new stitches", (await serverEntry(1, "2030-01-01", "Day")).data.stitch, 600000);
  const before = B.changes;
  await B.Sync.pull(false);
  check("B sees 6,00,000 after its check", B.find(1, "2030-01-01", "Day").stitch, 600000);
  check("B was told to redraw the page", B.changes > before, true);
  check("B's bonus is recalculated (₹650 + 400)", Store.bonus(B.state, B.find(1, "2030-01-01", "Day")).bonus, 1050);
  const n = A.find(2, "2030-01-02", "Day");
  n.notes = "needle changed";
  await A.Sync.push();
  await B.Sync.pull(false);
  check("Notes travel too", B.find(2, "2030-01-02", "Day").notes, "needle changed");
  await C.Sync.pull(true);
  check("C sees both changes after a full reload", [C.find(1, "2030-01-01", "Day").stitch, C.find(2, "2030-01-02", "Day").notes], [600000, "needle changed"]);

  // -------------------------------------------------------------------------
  section = "4. Two people edit the same shift — nobody is silently overwritten";
  await B.Sync.pull(false);
  A.find(1, "2030-01-01", "Night").stitch = 500000;
  B.find(1, "2030-01-01", "Night").stitch = 455555;   // B has not seen A's change yet
  await A.Sync.push();
  await B.Sync.push();
  check("Server keeps the first save (A: 5,00,000)", (await serverEntry(1, "2030-01-01", "Night")).data.stitch, 500000);
  check("B now shows A's version", B.find(1, "2030-01-01", "Night").stitch, 500000);
  check("B gets a clear message", /changed on another device first/.test(B.lastToast()), true);
  check("B has nothing stuck waiting", B.Sync.pendingCount(), 0);
  B.find(1, "2030-01-01", "Night").stitch = 455555;  // B makes the change again, now on the latest version
  await B.Sync.push();
  check("B's second try is saved", (await serverEntry(1, "2030-01-01", "Night")).data.stitch, 455555);
  await A.Sync.pull(false);
  check("A sees B's second try", A.find(1, "2030-01-01", "Night").stitch, 455555);

  // -------------------------------------------------------------------------
  section = "5. Two people fill the same empty shift";
  const a5 = entry(3, "2030-01-05", "Day", 510000, "Fixed", ["RAMU"]);
  const b5 = entry(3, "2030-01-05", "Day", 410000, "Stitch", ["SHYAM"]);
  A.state.entries.push(a5);
  B.state.entries.push(b5);
  await A.Sync.push();
  await B.Sync.push();
  const srv5 = (await server()).entries.filter((e) => e.data.machine === 3 && e.data.date === "2030-01-05" && e.data.shift === "Day");
  check("Server has only one entry for M-3, 5 Jan, Day", srv5.length, 1);
  check("It is the first one saved (A)", srv5[0].data.stitch, 510000);
  check("B now shows A's entry, not two entries", B.state.entries.filter((e) => e.machine === 3 && e.date === "2030-01-05" && e.shift === "Day").map((e) => e.stitch), [510000]);
  check("B is told it was already entered", /already entered on another device/.test(B.lastToast()), true);

  // -------------------------------------------------------------------------
  section = "6. Deletes reach the other devices";
  A.state.entries = A.state.entries.filter((e) => !(e.machine === 2 && e.date === "2030-01-02"));
  await A.Sync.push();
  check("Server no longer has M-2, 2 Jan", await serverEntry(2, "2030-01-02", "Day"), undefined);
  await B.Sync.pull(false);
  check("B no longer has it", B.find(2, "2030-01-02", "Day"), undefined);
  await C.Sync.pull(true);
  check("C (full reload) no longer has it", C.find(2, "2030-01-02", "Day"), undefined);

  section = "7. One person edits a shift while another deletes it";
  await A.Sync.pull(false); await B.Sync.pull(false);
  A.state.entries = A.state.entries.filter((e) => !(e.machine === 3 && e.date === "2030-01-05"));
  await A.Sync.push();
  B.find(3, "2030-01-05", "Day").stitch = 999999;
  await B.Sync.push();
  check("The delete stays (server has no M-3, 5 Jan)", await serverEntry(3, "2030-01-05", "Day"), undefined);
  check("B is told it was deleted", /deleted on another device/.test(B.lastToast()), true);
  check("B no longer shows it", B.find(3, "2030-01-05", "Day"), undefined);
  // the same slot can be filled again after a delete
  B.state.entries.push(entry(3, "2030-01-05", "Day", 300000, "Stitch", ["RAMU"]));
  await B.Sync.push();
  check("The emptied shift can be entered again", (await serverEntry(3, "2030-01-05", "Day")).data.stitch, 300000);

  // -------------------------------------------------------------------------
  section = "8. Settings: rates, staff, days worked";
  await A.Sync.pull(false); await B.Sync.pull(false);
  const r1 = JSON.parse(JSON.stringify(Engine.DEFAULT_RATES)); r1.fixWage = 700;
  const r2 = JSON.parse(JSON.stringify(Engine.DEFAULT_RATES)); r2.fixWage = 720;
  A.state.rateHistory = [{ from: "2030-02", rates: Engine.normalizeRates(r1) }];
  B.state.rateHistory = [{ from: "2030-02", rates: Engine.normalizeRates(r2) }];
  await A.Sync.push();
  await B.Sync.push();
  check("Rates: the first save wins on the server (₹700)", (await server()).settings.rateHistory.value[0].rates.fixWage, 700);
  check("B now shows ₹700, with a message", [B.state.rateHistory[0].rates.fixWage, /Bonus rates was changed on another device/.test(B.lastToast())], [700, true]);
  A.state.staff.supervisors[0].salary = 26000;               // A changes staff…
  B.state.attendance = { "2030-02": { supervisors: { DHIRU: 26 } } }; // …B changes days worked: different parts, both kept
  await A.Sync.push(); await B.Sync.push();
  s = await server();
  check("Both different changes are kept", [s.settings.staff.value.supervisors[0].salary, s.settings.attendance.value["2030-02"].supervisors.DHIRU], [26000, 26]);
  await A.Sync.pull(false); await B.Sync.pull(false);
  check("A sees B's days worked; B sees A's salary", [A.state.attendance["2030-02"].supervisors.DHIRU, B.state.staff.supervisors[0].salary], [26, 26000]);
  const pay = (st) => Store.staffSalary(st, "supervisors", 2030, 2).rows.find((r) => r.name === "DHIRU").pay;
  check("DHIRU's pay is the same on both devices (26,000 × 26 ÷ 28)", [pay(A.state), pay(B.state)], [Math.round(26000 * 26 / 28), Math.round(26000 * 26 / 28)]);
  Store.setExtraPay(A.state, "operators", "RAMU", 2030, 2, 1500, "Good work");   // extra pay travels too
  await A.Sync.push(); await B.Sync.pull(false);
  check("Extra pay typed on A appears on B", Store.extraFor(B.state, "operators", "RAMU", 2030, 2), { amount: 1500, note: "Good work" });
  Store.setHoliday(B.state, "2030-02-10", "Diwali");                               // holidays travel too
  await B.Sync.push(); await A.Sync.pull(false);
  check("Paid holiday marked on B appears on A", Store.holidaysIn(A.state, 2030, 2), [{ date: "2030-02-10", name: "Diwali" }]);
  // Move (owner, 26 Nov 2026): A moves an entry onto a slot that has one (replace) and to another month
  Store.upsert(A.state, { machine: 7, date: "2030-02-20", shift: "Day", stitch: 450000, mode: "Fixed", ops: ["RAMU"] });
  Store.upsert(A.state, { machine: 7, date: "2030-02-21", shift: "Day", stitch: 300000, mode: "Fixed", ops: ["SHYAM"] });
  await A.Sync.push(); await B.Sync.pull(false);
  const mv = Store.findSlot(A.state, 7, "2030-02-20", "Day");
  Store.moveEntry(A.state, mv.id, { machine: 7, date: "2030-02-21", shift: "Day" }, true);
  await A.Sync.push();
  check("Move with replace is accepted online (no slot clash)", A.Sync.pendingCount(), 0);
  await B.Sync.pull(false);
  check("B sees the moved entry on 21 Feb and 20 Feb empty", [Store.findSlot(B.state, 7, "2030-02-21", "Day").stitch, Store.findSlot(B.state, 7, "2030-02-20", "Day")], [450000, undefined]);
  Store.moveEntry(A.state, mv.id, { machine: 8, date: "2030-03-02", shift: "Night" });
  await A.Sync.push(); await B.Sync.pull(false);
  check("Move to another month and machine reaches B", Store.findSlot(B.state, 8, "2030-03-02", "Night").ops, ["RAMU"]);
  A.state.operators.push("GOPAL");
  await A.Sync.push(); await B.Sync.pull(false);
  check("A new operator appears on B", B.state.operators.includes("GOPAL"), true);

  // -------------------------------------------------------------------------
  section = "9. No internet: changes wait and are sent later";
  B.online = false;
  B.state.entries.push(entry(4, "2030-01-10", "Day", 470000, "Fixed", ["GOPAL"]));
  B.find(1, "2030-01-01", "Day").notes = "typed offline";
  await B.Sync.push();
  check("B says offline", B.Sync.status.kind, "offline");
  check("2 changes waiting on B", B.Sync.pendingCount(), 2);
  check("B keeps them in its own storage", JSON.parse(B.mem[Store.KEY]).entries.some((e) => e.machine === 4 && e.date === "2030-01-10"), true);
  check("Server does not have them yet", await serverEntry(4, "2030-01-10", "Day"), undefined);
  // B is closed and opened again, still offline
  const B2 = device("supervisor", { mem: B.mem });
  B2.online = false;
  check("Re-opened offline: still online mode, not a new empty device", await B2.init(), "cloud");
  check("Re-opened offline: shows its saved data", B2.find(4, "2030-01-10", "Day").stitch, 470000);
  check("Re-opened offline: status offline", B2.Sync.status.kind, "offline");
  B2.online = true;
  await B2.Sync.push();
  check("Back online: everything is sent", B2.Sync.pendingCount(), 0);
  check("Server now has the offline entry", (await serverEntry(4, "2030-01-10", "Day")).data.stitch, 470000);
  check("…and the offline note", (await serverEntry(1, "2030-01-01", "Day")).data.notes, "typed offline");
  await A.Sync.pull(false);
  check("A sees the offline work", [!!A.find(4, "2030-01-10", "Day"), A.find(1, "2030-01-01", "Day").notes], [true, "typed offline"]);
  await B.Sync.pull(true); // the first B copy catches up too

  // -------------------------------------------------------------------------
  section = "10. Restore a backup over everything";
  const backupEntries = [entry(5, "2030-03-01", "Day", 520000, "Fixed", ["RAMU"]), entry(5, "2030-03-01", "Night", 430000, "Stitch", ["SHYAM"])];
  A.state.entries = backupEntries.map((e) => ({ ...e }));
  await A.Sync.push();
  s = await server();
  check("Server has exactly the 2 backup entries", s.entries.map((e) => e.data.date + " " + e.data.shift).sort(), ["2030-03-01 Day", "2030-03-01 Night"]);
  await B2.Sync.pull(true); await C.Sync.pull(true);
  check("Other devices show exactly the backup", [B2.state.entries.length, C.state.entries.length], [2, 2]);

  // -------------------------------------------------------------------------
  section = "11. A full month (840 June shifts, M-1 … M-14) in one go";
  const june = Store.fromSeed(seedBox.SEED_JUNE_2026);
  A.state.entries = june.entries;
  june.operators.forEach((o) => { if (!A.state.operators.includes(o)) A.state.operators.push(o); });
  A.state.rateHistory = [];
  const t0 = Date.now();
  await A.Sync.push();
  const secs = (Date.now() - t0) / 1000;
  s = await server();
  check("Server has 840 entries", s.entries.length, 840);
  check(`Upload took under 30 s (${secs.toFixed(1)} s)`, secs < 30, true);
  const D = device("new laptop");
  await D.init();
  check("A new device gets all 840", D.state.entries.length, 840);
  check("June bonus on the new device = ₹6,22,086 (M-1 … M-14)", Store.dashboard(D.state, 2026, 6, {}).kpi.bonus, 622086);
  check("June salary on the new device = on device A", Store.salary(D.state, 2026, 6).totals.total, Store.salary(A.state, 2026, 6).totals.total);

  // -------------------------------------------------------------------------
  section = "12. Bad data is refused and not resent forever";
  A.state.entries.push({ id: Store.uid(), machine: 1, date: "2030-13-45x", shift: "Evening", ops: [] });
  await A.Sync.push();
  check("Server refused it", (await server()).entries.length, 840);
  check("A is told why", /Not saved online/.test(A.lastToast()), true);
  check("It is not resent on the next save", A.Sync.pendingCount(), 0);
  A.state.entries.pop();

  // -------------------------------------------------------------------------
  section = "13. Without the online database the app works as before (this browser only)";
  const L = device("vercel", { staticHost: true });
  check("Static host → local mode", await L.init(), "local");
  check("Status says this browser only", L.Sync.status.kind, "local");
  const F = device("first-offline");
  F.online = false;
  check("Never connected and offline → local mode (demo)", await F.init(), "local");

  // -------------------------------------------------------------------------
  section = "14. API checks";
  const many = Array.from({ length: 11 }, (_, i) => ({ type: "setting", key: "attendance", baseVersion: null, value: i }));
  check("More than 10 changes in one request → refused (413)", (await api("sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops: many }) })).status, 413);
  check("Bad 'since' → 400", (await api("changes?since=abc")).status, 400);
  check("Unknown address → 404", (await api("nothing")).status, 404);
  check("Unknown setting name → refused", (await api("sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops: [{ type: "setting", key: "hack", baseVersion: null, value: 1 }] }) })).body.results[0].ok, false);
  check("Broken body → 400", (await api("sync", { method: "POST", headers: { "content-type": "application/json" }, body: "{" })).status, 400);
  const ch = await api("changes?since=0");
  check("Changes list includes deleted entries (so devices can remove them)", ch.body.entries.some((e) => e.deleted), true);

  // -------------------------------------------------------------------------
  section = "15. Sign-in (Cloudflare Access token checked by the server)";
  const mod = await import("file://" + path.join(__dirname, "../functions/api/[[path]].js").replace(/\\/g, "/"));
  const subtle = webcrypto.subtle;
  const kp = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk = { ...(await subtle.exportKey("jwk", kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  const TEAM = "factory.cloudflareaccess.com", AUD = "aud-123";
  const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  async function token(payload, key = kp.privateKey, kid = "k1") {
    const h = b64u(JSON.stringify({ alg: "RS256", kid, typ: "JWT" })), p = b64u(JSON.stringify(payload));
    const sig = await subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(h + "." + p));
    return h + "." + p + "." + b64u(sig);
  }
  const realFetch = global.fetch;
  global.fetch = async (u, o) => (String(u) === `https://${TEAM}/cdn-cgi/access/certs` ? new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } }) : realFetch(u, o));
  const fakeDB = {};
  const call = async (host, env, headers = {}) => {
    const res = await mod.onRequest({ request: new Request(`https://${host}/api/me`, { headers }), env: { DB: fakeDB, ...env }, params: { path: ["me"] } });
    return { status: res.status, body: await res.json() };
  };
  const now = Math.floor(Date.now() / 1000);
  const good = await token({ email: "owner@factory.in", aud: [AUD], iss: `https://${TEAM}`, exp: now + 3600 });
  const accessEnv = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
  check("Online address without sign-in set up → closed (503)", (await call("stitchsync.example.in", {})).status, 503);
  check("Sign-in set up, no token → 401", (await call("stitchsync.example.in", accessEnv)).status, 401);
  const ok = await call("stitchsync.example.in", accessEnv, { "cf-access-jwt-assertion": good });
  check("Valid token → allowed, with the person's email", [ok.status, ok.body.user], [200, "owner@factory.in"]);
  check("Token in the CF_Authorization cookie also works", (await call("stitchsync.example.in", accessEnv, { cookie: "CF_Authorization=" + good })).status, 200);
  check("Token for another app (wrong aud) → 401", (await call("stitchsync.example.in", accessEnv, { "cf-access-jwt-assertion": await token({ email: "x@y", aud: ["other"], iss: `https://${TEAM}`, exp: now + 3600 }) })).status, 401);
  check("Expired token → 401", (await call("stitchsync.example.in", accessEnv, { "cf-access-jwt-assertion": await token({ email: "x@y", aud: [AUD], iss: `https://${TEAM}`, exp: now - 10 }) })).status, 401);
  const other = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  check("Token signed by someone else → 401", (await call("stitchsync.example.in", accessEnv, { "cf-access-jwt-assertion": await token({ email: "x@y", aud: [AUD], iss: `https://${TEAM}`, exp: now + 3600 }, other.privateKey) })).status, 401);
  check("Changed email inside a real token → 401", (await call("stitchsync.example.in", accessEnv, { "cf-access-jwt-assertion": good.split(".")[0] + "." + b64u(JSON.stringify({ email: "boss@factory.in", aud: [AUD], iss: `https://${TEAM}`, exp: now + 3600 })) + "." + good.split(".")[2] })).status, 401);
  check("Wrong issuer → 401", (await call("stitchsync.example.in", accessEnv, { "cf-access-jwt-assertion": await token({ email: "x@y", aud: [AUD], iss: "https://evil.cloudflareaccess.com", exp: now + 3600 }) })).status, 401);
  check("Header x-test-user is ignored online", (await call("stitchsync.example.in", {}, { "x-test-user": "boss" })).status, 503);
  check("Local testing (localhost) is open", (await call("localhost", {})).status, 200);
  const open = await call("stitchsync.example.in", { OPEN_ACCESS: "1" });
  check("Sign-in switched off (OPEN_ACCESS=1) → open to anyone", [open.status, open.body.user], [200, "anyone"]);
  check("OPEN_ACCESS=1 wins even if Access settings are still stored", (await call("stitchsync.example.in", { OPEN_ACCESS: "1", ...accessEnv })).status, 200);
  check("OPEN_ACCESS=0 keeps it closed", (await call("stitchsync.example.in", { OPEN_ACCESS: "0", ...accessEnv })).status, 401);
  check("No database connected → clear message (503)", (await mod.onRequest({ request: new Request("https://localhost/api/me"), env: {}, params: { path: ["me"] } })).status, 503);
  global.fetch = realFetch;

  // -------------------------------------------------------------------------
  let cur = "", failed = 0;
  for (const r of results) {
    if (r.section !== cur) { cur = r.section; console.log("\n" + cur); }
    if (!r.ok) failed++;
    console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  (" + r.detail + ")" : ""}`);
  }
  console.log(`\n${results.length - failed}/${results.length} online checks pass${failed ? `, ${failed} FAIL` : ""}`);
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
