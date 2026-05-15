/* Yoyong Masamba TV — Update Notifier (Settings-only, no overlay on TV)
 *
 * Worker: GET /api/version
 * - Auto-check on app open (silent), cache TTL 6h
 * - Status broadcast via window event "ym:update-status" + window.YoyongUpdate.lastStatus
 * - Settings page boleh subscribe & render UI di tempatnya sendiri
 * - DIALOG hanya muncul saat ada update DAN halaman aktif punya wadah
 *   <div data-ym-update-host>; jika tidak ada, tidak menumpang di player TV.
 */
(function () {
  "use strict";

  var CACHE_KEY_LAST_FETCH = "ym_update_last_fetch";
  var CACHE_KEY_LAST_VERSION = "ym_update_last_version";
  var CACHE_KEY_DISMISSED_VC = "ym_update_dismissed_version_code";
  var TTL_MS = 6 * 60 * 60 * 1000;
  var REQ_TIMEOUT_MS = 5000;
  var ENDPOINT_PATH = "/api/version";

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function getWorkerBase() {
    try {
      var override = lsGet("update_worker_base");
      if (override) return override.replace(/\/+$/, "");
    } catch (e) {}
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getWorkerBaseUrl === "function") {
        var b = window.AndroidBridge.getWorkerBaseUrl();
        if (b) return String(b).replace(/\/+$/, "");
      }
    } catch (e) {}
    return "https://yoyong-update-worker.yoyongmasamba.workers.dev";
  }

  function getEndpointUrl() { return getWorkerBase() + ENDPOINT_PATH; }

  function buildDownloadUrl(meta) {
    if (!meta || !meta.url) return null;
    var rel = String(meta.url);
    if (/^https?:\/\//i.test(rel)) return rel;
    return getWorkerBase() + (rel.charAt(0) === "/" ? rel : "/" + rel);
  }

  function getInstalledVersionCode() {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getVersionCode === "function") {
        var vc = parseInt(window.AndroidBridge.getVersionCode(), 10);
        if (!isNaN(vc)) return vc;
      }
    } catch (e) {}
    return 0;
  }

  function getInstalledVersionName() {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getVersionName === "function") {
        var n = window.AndroidBridge.getVersionName();
        if (n) return String(n);
      }
    } catch (e) {}
    return "?";
  }

  function fetchWithTimeout(url, ms) {
    return new Promise(function (resolve, reject) {
      var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctrl) try { ctrl.abort(); } catch (e) {}
        reject(new Error("timeout"));
      }, ms);
      var opts = ctrl ? { signal: ctrl.signal, cache: "no-store" } : { cache: "no-store" };
      fetch(url, opts).then(function (r) { clearTimeout(timer); resolve(r); })
        .catch(function (err) { clearTimeout(timer); reject(err); });
    });
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fmtSize(bytes) {
    var b = parseInt(bytes, 10);
    if (isNaN(b) || b <= 0) return "";
    if (b >= 1024 * 1024) return (b / 1024 / 1024).toFixed(2) + " MB";
    return Math.round(b / 1024) + " KB";
  }

  // ====== Status broadcaster (untuk Settings page) ======
  var lastStatus = null;
  function broadcast(status) {
    lastStatus = status;
    try {
      window.dispatchEvent(new CustomEvent("ym:update-status", { detail: status }));
    } catch (e) {}
  }

  // ====== Update dialog (HANYA jika host element ada, atau dipanggil manual) ======
  function findHost() {
    return document.querySelector("[data-ym-update-host]");
  }

  function showDialogInHost(meta, opts) {
    opts = opts || {};
    var host = findHost();
    if (!host) {
      // Tidak ada host element → fallback ke modal overlay penuh layar
      // hanya kalau dipanggil manual (force user action)
      if (opts.forceShow) {
        showFullscreenDialog(meta, opts);
      }
      return;
    }
    host.innerHTML = renderDialogHtml(meta, opts, true);
    bindDialog(host, meta);
  }

  function showFullscreenDialog(meta, opts) {
    var prev = document.querySelector(".ym-update-dialog");
    if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    var box = document.createElement("div");
    box.className = "ym-update-dialog";
    box.style.cssText =
      "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:300100;" +
      "background:#0c1220;border:1px solid #2c3650;border-radius:12px;color:#fff;" +
      "padding:18px 20px;max-width:88vw;width:460px;font-family:'Segoe UI',Tahoma,sans-serif;" +
      "box-shadow:0 18px 48px rgba(0,0,0,.6)";
    box.innerHTML = renderDialogHtml(meta, opts, false);
    document.body.appendChild(box);
    bindDialog(box, meta);
  }

  function renderDialogHtml(meta, opts, isHosted) {
    var name = meta.versionName || ("v" + meta.versionCode);
    var size = fmtSize(meta.sizeBytes);
    var notes = meta.changelog || "";
    var installedName = getInstalledVersionName();
    var installedVC = getInstalledVersionCode();
    var serverVC = parseInt(meta.versionCode, 10) || 0;
    var hasNew = serverVC > installedVC;
    var title = hasNew ? "Versi baru tersedia" : "Aplikasi sudah versi terbaru";
    var subtitle = "Server: " + escapeHtml(name) +
                   "  ·  Terinstall: " + escapeHtml(installedName) +
                   (size ? "  ·  " + escapeHtml(size) : "");
    var primaryBtn = hasNew
      ? '<button class="ym-update-now" style="padding:9px 16px;border-radius:8px;border:1px solid #ffc342;background:linear-gradient(135deg,#20d6c7,#ffc342);color:#02040d;font-weight:800;cursor:pointer">Update Sekarang</button>'
      : '<button class="ym-update-close" style="padding:9px 16px;border-radius:8px;border:1px solid #2c3650;background:transparent;color:#fff;font-weight:700;cursor:pointer">Tutup</button>';
    var secondaryBtn = hasNew
      ? '<button class="ym-update-later" style="padding:9px 16px;border-radius:8px;border:1px solid #2c3650;background:transparent;color:#fff;font-weight:700;cursor:pointer">Nanti</button>'
      : "";

    return '<div style="font-size:18px;font-weight:800;margin-bottom:6px;color:#fff">' + escapeHtml(title) + '</div>' +
           '<div style="font-size:12px;color:#aab7c8;margin-bottom:12px">' + subtitle + '</div>' +
           (notes ? '<div style="font-size:13px;color:#dce7ef;white-space:pre-wrap;max-height:220px;overflow:auto;background:rgba(0,0,0,.18);padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,.08);margin-bottom:14px">' + escapeHtml(notes) + '</div>' : '') +
           '<div style="display:flex;gap:10px;justify-content:flex-end">' + secondaryBtn + primaryBtn + '</div>';
  }

  function bindDialog(box, meta) {
    var laterBtn = box.querySelector(".ym-update-later");
    if (laterBtn) laterBtn.addEventListener("click", function () {
      try { lsSet(CACHE_KEY_DISMISSED_VC, String(meta.versionCode || 0)); } catch (e) {}
      removeDialog(box);
    });
    var nowBtn = box.querySelector(".ym-update-now");
    if (nowBtn) nowBtn.addEventListener("click", function () {
      var url = buildDownloadUrl(meta);
      var fname = meta.apkKey ? String(meta.apkKey).split("/").pop() : ("yoyong-v" + (meta.versionCode || "x") + ".apk");
      if (url && window.AndroidBridge && typeof window.AndroidBridge.downloadAndInstall === "function") {
        try { window.AndroidBridge.downloadAndInstall(url, fname); } catch (e) {}
      } else if (url && window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === "function") {
        try { window.AndroidBridge.openExternalUrl(url); } catch (e) {}
      } else if (url) {
        try { window.open(url, "_blank"); } catch (e) {}
      }
      removeDialog(box);
    });
    var closeBtn = box.querySelector(".ym-update-close");
    if (closeBtn) closeBtn.addEventListener("click", function () { removeDialog(box); });
  }

  function removeDialog(box) {
    if (box && box.parentNode && !box.hasAttribute("data-ym-update-host")) {
      box.parentNode.removeChild(box);
    } else if (box && box.hasAttribute("data-ym-update-host")) {
      box.innerHTML = "";
    }
  }

  function evalState(meta, opts) {
    if (!meta || meta.versionCode == null) return { state: "unknown" };
    var serverVC = parseInt(meta.versionCode, 10) || 0;
    var installedVC = getInstalledVersionCode();
    var force = !!(opts && opts.forceShow);
    var dismissedVC = parseInt(lsGet(CACHE_KEY_DISMISSED_VC), 10) || 0;

    var name = meta.versionName || ("v" + serverVC);
    var installedName = getInstalledVersionName();

    if (serverVC > installedVC) {
      if (force || serverVC !== dismissedVC) {
        showDialogInHost(meta, opts);
      }
      return {
        state: "available",
        serverName: name, serverCode: serverVC,
        installedName: installedName, installedCode: installedVC,
        meta: meta
      };
    }
    if (force) showDialogInHost(meta, opts);
    return {
      state: "uptodate",
      serverName: name, serverCode: serverVC,
      installedName: installedName, installedCode: installedVC,
      meta: meta
    };
  }

  function withinTTL() {
    var t = parseInt(lsGet(CACHE_KEY_LAST_FETCH), 10) || 0;
    return (Date.now() - t) < TTL_MS;
  }

  function checkUpdate(force, forceShow) {
    var url = getEndpointUrl();
    if (!url) return;

    broadcast({ state: "checking" });

    if (!force && withinTTL()) {
      try {
        var cached = JSON.parse(lsGet(CACHE_KEY_LAST_VERSION) || "null");
        if (cached) {
          var status = evalState(cached, { forceShow: forceShow });
          status.fromCache = true;
          broadcast(status);
          return;
        }
      } catch (e) {}
    }

    fetchWithTimeout(url, REQ_TIMEOUT_MS).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (meta) {
      try {
        lsSet(CACHE_KEY_LAST_FETCH, String(Date.now()));
        lsSet(CACHE_KEY_LAST_VERSION, JSON.stringify(meta));
      } catch (e) {}
      var status = evalState(meta, { forceShow: forceShow });
      status.fromCache = false;
      broadcast(status);
    }).catch(function (err) {
      broadcast({ state: "error", message: err && err.message ? err.message : "error" });
    });
  }

  function start() {
    setTimeout(function () { checkUpdate(false, false); }, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }

  window.YoyongUpdate = {
    check: function () { checkUpdate(true, true); },
    silentCheck: function () { checkUpdate(true, false); },
    base: getWorkerBase,
    endpoint: getEndpointUrl,
    get lastStatus() { return lastStatus; }
  };
})();
