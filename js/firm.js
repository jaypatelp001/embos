/*
 * EmbOS — which firm this page works for (owner, 30 Nov 2026: one app, switch firm from the sidebar).
 *
 *   f1 = "ST PRODUCTION": 14 machines, the original rules (M-1 … M-9, M-10, M-11 … M-14).
 *   f2 = "SA PRODUCTION": 5 machines, Pallu / C Pallu and Multi / Sequence (see FIRM2_SA_PRODUCTION_ANALYSIS.md).
 *
 * Loaded before every other script: the engine, the store (each firm keeps its own saved data), the Excel
 * import / export and the screens all read window.EMBOS_FIRM once at load. Switching firm saves the choice in
 * this browser and reloads the page.
 */
(function (root) {
  "use strict";
  const KEY = "embos.firm";
  const FIRMS = {
    f1: { id: "f1", name: "Shiv Trend", short: "ST", file: "ST" },   // shown names (owner, 6 Dec 2026): ST = Shiv Trend
    f2: { id: "f2", name: "Shiv Arts", short: "SA", file: "SA" },    // SA = Shiv Arts
  };
  let id = "f1";
  try { const v = root.localStorage && root.localStorage.getItem(KEY); if (v && FIRMS[v]) id = v; } catch (e) { /* no storage: Firm 1 */ }
  root.EMBOS_FIRM = id;
  root.EMBOS_FIRMS = FIRMS;
  // CSS shows .f1-only / .f2-only parts of the page for the firm in use.
  if (root.document && root.document.documentElement) root.document.documentElement.classList.add("firm-" + id);
  /** Remember the firm in this browser and reload the page with it. */
  root.switchFirm = function (to) {
    if (!FIRMS[to] || to === root.EMBOS_FIRM) return false;
    try { root.localStorage.setItem(KEY, to); } catch (e) { return false; }
    try { root.sessionStorage.setItem("embos.noSplash", "1"); } catch (e) { /* splash just plays */ } // no opening animation on a firm switch (owner, 13 Dec 2026)
    root.location.reload();
    return true;
  };
})(window);
