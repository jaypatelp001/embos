/*
 * EmbOS cloud sync.
 *
 * When the app is served by Cloudflare Pages with the /api functions, every change is saved to the online
 * database (D1) and every device sees the same data. When /api is not there (plain file, Vercel, python
 * server) the app keeps working exactly as before, saving in this browser only ("local" mode).
 *
 * How it works
 *   - The browser keeps a copy of the data (fast start, works while offline) and a "snapshot": the version
 *     of every entry / settings part it last got from the server.
 *   - push(): compares the data with the snapshot and sends only what changed, in small batches. Each change
 *     carries the version it was based on; if someone else changed the same thing first, the server refuses
 *     and sends its version, which replaces ours (with a message), so nobody silently overwrites anybody.
 *   - Changes that cannot be sent (no internet) stay in the browser and are sent when the connection is back.
 *   - Every few seconds the app asks the server what changed since the last time and applies it.
 */
(function (root) {
  "use strict";
  const Store = root.Store;

  const SNAP_KEY = "stitchsync.cloud.snapshot";
  const SETTING_KEYS = ["operators", "salary", "rateHistory", "staff", "attendance", "extraPay", "holidays", "advances", "machines"];
  const BATCH = 10;            // changes per request (server limit)
  const POLL_MS = 15000;       // ask for other devices' changes
  const FULL_MS = 10 * 60000;  // full reload now and then, as a safety net
  const RETRY_MS = 10000;      // retry sending after a network problem

  // Same text for the same data, whatever the key order.
  function canon(v) {
    if (v === undefined) return "null";
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  }
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  const S = {
    mode: "starting",        // starting | local | cloud
    user: null,
    status: { kind: "starting", text: "Connecting…" },
    state: null,
    hooks: {},
    snap: { seq: 0, entries: {}, settings: {} },
    rejected: {},            // id → canon text the server refused (bad data); not resent until it changes
    busy: false, again: false, retryTimer: null, pollTimer: null, lastFull: 0,
  };

  // ---------------------------------------------------------------------------
  function setStatus(kind, text) {
    S.status = { kind, text };
    if (S.hooks.onStatus) S.hooks.onStatus(S.status, S);
  }
  function saveSnap() { try { localStorage.setItem(SNAP_KEY, JSON.stringify(S.snap)); } catch (e) { /* ignore */ } }
  function loadSnap() {
    try { const s = JSON.parse(localStorage.getItem(SNAP_KEY) || "null"); if (s && s.entries && s.settings) return s; } catch (e) { /* ignore */ }
    return { seq: 0, entries: {}, settings: {} };
  }

  async function api(path, opts = {}, timeoutMs = 20000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch("/api/" + path, { ...opts, signal: ctl.signal, credentials: "same-origin", headers: { "content-type": "application/json", ...(opts.headers || {}) } });
      const type = res.headers.get("content-type") || "";
      const body = type.includes("application/json") ? await res.json() : null;
      return { status: res.status, body };
    } finally { clearTimeout(t); }
  }

  // ---------------------------------------------------------------------------
  // What has this device changed that the server does not have yet?
  function pendingOps() {
    const st = S.state, ops = [];
    const ids = new Set();
    const puts = [];
    for (const e of st.entries) {
      ids.add(e.id);
      const c = canon(e), s = S.snap.entries[e.id];
      if (S.rejected[e.id] === c) continue;
      if (!s) puts.push({ type: "entry", id: e.id, baseVersion: null, data: clone(e) });
      else if (s.j !== c) puts.push({ type: "entry", id: e.id, baseVersion: s.v, data: clone(e) });
    }
    for (const id of Object.keys(S.snap.entries)) if (!ids.has(id)) ops.push({ type: "entry", id, baseVersion: S.snap.entries[id].v, data: null });
    for (const key of SETTING_KEYS) {
      const val = st[key] === undefined ? null : st[key];
      const c = canon(val), s = S.snap.settings[key];
      if (!s) { if (val !== null) ops.push({ type: "setting", key, baseVersion: null, value: clone(val) }); }
      else if (s.j !== c) ops.push({ type: "setting", key, baseVersion: s.v, value: clone(val) });
    }
    return ops.concat(puts); // deletes and settings first, so a cleared slot can be filled again
  }
  /** Changed here and not sent yet (an entry that only exists on the server is not "ours"). */
  const isDirtyEntry = (id) => {
    const local = S.state.entries.find((e) => e.id === id), s = S.snap.entries[id];
    if (!local) return false;
    return !s || s.j !== canon(local);
  };
  const isDeletedHere = (id) => !!S.snap.entries[id] && !S.state.entries.some((e) => e.id === id);
  const isDirtySetting = (key) => {
    const s = S.snap.settings[key], val = S.state[key] === undefined ? null : S.state[key];
    return s ? s.j !== canon(val) : val !== null && canon(val) !== "null";
  };

  // ---------------------------------------------------------------------------
  // Apply what the server sent (full data, or only the changes).
  function applyServer(data, full) {
    const st = S.state;
    let changed = false;
    const seen = new Set();
    for (const row of data.entries) {
      seen.add(row.id);
      const known = S.snap.entries[row.id];
      if (known && known.v >= row.version && !full) continue;          // already have it
      if (isDirtyEntry(row.id) || isDeletedHere(row.id)) continue;     // ours is waiting to be sent; push sorts it out
      const i = st.entries.findIndex((e) => e.id === row.id);
      if (row.deleted || !row.data) {
        if (i >= 0) { st.entries.splice(i, 1); changed = true; }
        delete S.snap.entries[row.id];
      } else {
        const d = { ...row.data, id: row.id };
        // A clean local entry in the same slot under another id is out of date: the server's wins.
        const j = st.entries.findIndex((e) => e.id !== row.id && e.machine === d.machine && e.date === d.date && e.shift === d.shift && !isDirtyEntry(e.id));
        if (j >= 0) { delete S.snap.entries[st.entries[j].id]; st.entries.splice(j, 1); changed = true; }
        const k = st.entries.findIndex((e) => e.id === row.id);
        if (k >= 0) { if (canon(st.entries[k]) !== canon(d)) { st.entries[k] = d; changed = true; } }
        else { st.entries.push(d); changed = true; }
        S.snap.entries[row.id] = { v: row.version, j: canon(d) };
      }
    }
    if (full) {
      // Gone from the server and not changed here → someone deleted it.
      for (let i = st.entries.length - 1; i >= 0; i--) {
        const e = st.entries[i];
        if (!seen.has(e.id) && S.snap.entries[e.id] && !isDirtyEntry(e.id)) { st.entries.splice(i, 1); delete S.snap.entries[e.id]; changed = true; }
      }
      for (const id of Object.keys(S.snap.entries)) if (!seen.has(id) && !st.entries.some((e) => e.id === id)) delete S.snap.entries[id];
    }
    for (const [key, s] of Object.entries(data.settings || {})) {
      if (!SETTING_KEYS.includes(key)) continue;
      const known = S.snap.settings[key];
      if (known && known.v >= s.version && !full) continue;
      if (isDirtySetting(key) && known) continue;
      if (canon(st[key] === undefined ? null : st[key]) !== canon(s.value)) { st[key] = clone(s.value); changed = true; }
      S.snap.settings[key] = { v: s.version, j: canon(s.value) };
    }
    S.snap.seq = Math.max(S.snap.seq || 0, data.seq || 0);
    // Defaults the server never had (e.g. the staff list) count as local changes and are sent by push().
    fixShape(st);
    Store.save(st);
    saveSnap();
    return changed;
  }
  function fixShape(st) {
    if (!Array.isArray(st.operators)) st.operators = [];
    if (st.salary === null) delete st.salary;
    Store.ensureShape(st);
  }

  // ---------------------------------------------------------------------------
  async function push() {
    if (S.mode !== "cloud") return;
    if (S.busy) { S.again = true; return; }
    S.busy = true;
    clearTimeout(S.retryTimer);
    let conflicts = 0, sent = 0;
    try {
      do {
        S.again = false;
        const ops = pendingOps();
        if (!ops.length) break;
        const total = ops.length;
        for (let i = 0; i < ops.length; i += BATCH) {
          const chunk = ops.slice(i, i + BATCH);
          if (total > BATCH) setStatus("saving", `Saving online… ${Math.min(i + BATCH, total)} of ${total}`);
          else setStatus("saving", "Saving online…");
          let res;
          try { res = await api("sync", { method: "POST", body: JSON.stringify({ ops: chunk }) }); }
          catch (e) { throw Object.assign(new Error("offline"), { offline: true }); }
          if (res.status === 401 || res.status === 403) throw Object.assign(new Error("signin"), { signin: true });
          if (res.status !== 200 || !res.body || !Array.isArray(res.body.results)) throw new Error((res.body && res.body.error) || `Server answered ${res.status}`);
          res.body.results.forEach((r, k) => { const c = handleResult(chunk[k], r); conflicts += c; });
          sent += chunk.length;
          S.snap.seq = Math.max(S.snap.seq, res.body.seq || 0);
          saveSnap();
        }
      } while (S.again);
      const left = pendingOps().length;
      if (left) setStatus("offline", `${left} change${left === 1 ? "" : "s"} waiting to be saved`);
      else setStatus("ok", "Online · all changes saved");
    } catch (e) {
      const left = pendingOps().length;
      if (e.signin) setStatus("error", "Signed out · reload the page to sign in");
      else if (e.offline) setStatus("offline", `Offline · ${left} change${left === 1 ? "" : "s"} waiting`);
      else setStatus("error", `Not saved online: ${e.message}`);
      S.retryTimer = setTimeout(push, RETRY_MS);
    } finally {
      S.busy = false;
      Store.save(S.state);
      if (conflicts && S.hooks.onChange) S.hooks.onChange("conflict");
    }
    return sent;
  }

  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const slotText = (d) => {
    if (!d || !d.date) return "An entry";
    const [y, m, day] = d.date.split("-").map(Number);
    return `M-${d.machine}, ${String(day).padStart(2, "0")} ${MON[m - 1]} ${y}, ${d.shift}`;
  };

  function handleResult(op, r) {
    const st = S.state;
    if (op.type === "entry") {
      if (r.ok) {
        if (op.data === null) delete S.snap.entries[op.id];
        else S.snap.entries[op.id] = { v: r.version, j: canon(op.data) };
        delete S.rejected[op.id];
        return 0;
      }
      if (r.conflict) {
        const cur = r.current || {};
        const i = st.entries.findIndex((e) => e.id === op.id);
        if (cur.slotTaken && cur.data) {
          // Someone else already filled this machine / date / shift: show theirs.
          if (i >= 0) st.entries.splice(i, 1);
          delete S.snap.entries[op.id];
          const d = { ...cur.data, id: cur.id };
          const k = st.entries.findIndex((e) => e.id === cur.id);
          if (k >= 0) st.entries[k] = d; else st.entries.push(d);
          S.snap.entries[cur.id] = { v: cur.version, j: canon(d) };
          toast(`${slotText(d)} was already entered on another device. Their entry is shown — check it and edit if needed.`);
        } else if (cur.deleted || !cur.data) {
          if (i >= 0) st.entries.splice(i, 1);
          delete S.snap.entries[op.id];
          toast(`${slotText(op.data)} was deleted on another device, so your change was not saved.`);
        } else {
          const d = { ...cur.data, id: op.id };
          if (i >= 0) st.entries[i] = d; else st.entries.push(d);
          S.snap.entries[op.id] = { v: cur.version, j: canon(d) };
          toast(`${slotText(d)} was changed on another device first. Their version is shown — make your change again if needed.`);
        }
        return 1;
      }
      S.rejected[op.id] = op.data ? canon(op.data) : "";
      toast(`Not saved online: ${r.error || "the server refused this entry"}.`);
      return 1;
    }
    // settings
    if (r.ok) { S.snap.settings[op.key] = { v: r.version, j: canon(op.value) }; return 0; }
    if (r.conflict && r.current) {
      st[op.key] = clone(r.current.value);
      S.snap.settings[op.key] = { v: r.current.version, j: canon(r.current.value) };
      fixShape(st);
      toast(`${SETTING_LABEL[op.key] || "A setting"} was changed on another device first. Their version is shown — make your change again if needed.`);
      return 1;
    }
    toast(`Not saved online: ${r.error || "the server refused this change"}.`);
    return 1;
  }
  const SETTING_LABEL = { operators: "The operator list", salary: "Day rate", rateHistory: "Bonus rates", staff: "Supervisors / designers", attendance: "Days worked", extraPay: "Extra pay", holidays: "Paid holidays", advances: "Advances (upaad)" };
  const toast = (m) => { if (S.hooks.toast) S.hooks.toast(m, true); };

  // ---------------------------------------------------------------------------
  async function pull(full) {
    if (S.mode !== "cloud" || S.busy) return false;
    let res;
    try {
      res = full ? await api("data") : await api("changes?since=" + Math.max(0, (S.snap.seq || 0) - 20));
    } catch (e) { if (S.status.kind !== "offline") setStatus("offline", "Offline · showing the last data loaded"); return false; }
    if (res.status === 401 || res.status === 403) { setStatus("error", "Signed out · reload the page to sign in"); return false; }
    if (res.status !== 200 || !res.body) return false;
    if (full) S.lastFull = Date.now();
    const changed = applyServer(res.body, full);
    if (pendingOps().length) push();
    else if (S.status.kind !== "ok") setStatus("ok", "Online · all changes saved");
    if (changed && S.hooks.onChange) S.hooks.onChange("remote");
    return changed;
  }

  function startPolling() {
    clearInterval(S.pollTimer);
    S.pollTimer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      pull(Date.now() - S.lastFull > FULL_MS);
    }, POLL_MS);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pull(false); });
    window.addEventListener("online", () => { push(); pull(false); });
  }

  /** Does this browser hold data that the (empty) server should receive? */
  const hasLocalData = (st) => st.entries.length > 0 || (st.rateHistory && st.rateHistory.length > 0) || Object.keys(st.attendance || {}).length > 0 || Object.keys(st.extraPay || {}).length > 0 || Object.keys(st.holidays || {}).length > 0;

  // ---------------------------------------------------------------------------
  /**
   * Start syncing. Resolves to "cloud" or "local".
   * hooks: onChange(reason) → re-draw the page; onStatus(status); toast(msg, isError); confirm(msg) → boolean.
   */
  async function init(state, hooks) {
    S.state = state;
    S.hooks = hooks || {};
    let me;
    try { me = await api("me", {}, 6000); } catch (e) { me = null; }
    if (!me || me.status === 404 || !me.body || !me.body.cloud) {
      if (me === null && localStorage.getItem(SNAP_KEY)) {
        // This browser was online before: we are just offline now. Keep cloud mode and retry.
        S.mode = "cloud"; S.snap = loadSnap();
        setStatus("offline", "Offline · showing the last data loaded");
        startPolling();
        S.retryTimer = setTimeout(push, RETRY_MS);
        return "cloud";
      }
      S.mode = "local";
      setStatus("local", "Saved in this browser only");
      return "local";
    }
    if (me.status !== 200) {
      S.mode = "cloud";
      setStatus("error", me.status === 401 ? "Signed out · reload the page to sign in" : (me.body.error || "Online database not available"));
      return "cloud";
    }
    S.mode = "cloud";
    S.user = me.body.user;
    S.snap = loadSnap();
    setStatus("saving", "Loading online data…");
    let data;
    try { data = (await api("data")).body; } catch (e) { data = null; }
    if (!data) { setStatus("offline", "Offline · showing the last data loaded"); startPolling(); return "cloud"; }
    S.lastFull = Date.now();
    const serverEmpty = !data.entries.length && !Object.keys(data.settings || {}).length;
    const neverSynced = !Object.keys(S.snap.entries).length && !Object.keys(S.snap.settings).length;
    if (serverEmpty && neverSynced && hasLocalData(state)) {
      const n = state.entries.length;
      const ok = S.hooks.confirm ? S.hooks.confirm(`The online database is empty.\n\nUpload the ${n} entries and the settings saved in this browser, so every device sees them?\n\nOK = upload · Cancel = start empty online`) : false;
      if (!ok) { state.entries.length = 0; state.rateHistory = []; state.attendance = {}; state.extraPay = {}; state.holidays = {}; }
      S.snap = { seq: data.seq || 0, entries: {}, settings: {} };
      saveSnap();
      if (S.hooks.onChange) S.hooks.onChange("remote");
      await push();
    } else if (neverSynced) {
      // A new device: the server's data replaces whatever this browser had.
      S.snap = { seq: 0, entries: {}, settings: {} };
      state.entries.length = 0;
      for (const key of SETTING_KEYS) delete state[key];
      applyServer(data, true);
      fixShape(state);
      if (S.hooks.onChange) S.hooks.onChange("remote");
      await push(); // settings the server does not have yet (e.g. default staff list)
    } else {
      const changed = applyServer(data, true);
      if (changed && S.hooks.onChange) S.hooks.onChange("remote");
      await push();
    }
    if (!pendingOps().length) setStatus("ok", "Online · all changes saved");
    startPolling();
    return "cloud";
  }

  /** Changes made here that the server does not have yet. */
  function pendingCount() { return S.mode === "cloud" ? pendingOps().length : 0; }

  root.Sync = { init, push, pull, pendingCount, canon, get mode() { return S.mode; }, get user() { return S.user; }, get status() { return S.status; } };
})(typeof window !== "undefined" ? window : globalThis);
