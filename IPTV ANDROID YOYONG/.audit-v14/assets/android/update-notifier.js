/* Yoyong Masamba TV — Update Notifier + Visible Update Button
 *
 * Worker endpoint: GET /api/version
 * Auto-check on app open + visible floating button + manual check button.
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
      fetch(url, opts).then(function (r) {
        clearTimeout(timer);
        resolve(r);
      }).catch(function (err) {
        clearTimeout(timer);
        reject(err);
      });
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

  // ====== Visible floating button ======
  function ensureFloatingButton() {
    var existing = document.getElementById("ym-update-fab");
    if (existing) return existing;

    var fab = document.createElement("div");
    fab.id = "ym-update-fab";
    fab.style.cssText =
      "position:fixed;right:16px;bottom:16px;z-index:299900;" +
      "min-width:48px;height:48px;padding:0 14px;" +
      "display:inline-flex;align-items:center;justify-content:center;gap:8px;" +
      "background:linear-gradient(135deg,#202940,#0c1220);color:#fff;" +
      "border:1px solid #2c3650;border-radius:24px;" +
      "font:700 13px/1 'Segoe UI',Tahoma,sans-serif;" +
      "box-shadow:0 6px 18px rgba(0,0,0,.45);cursor:pointer;" +
      "user-select:none;-webkit-tap-highlight-color:transparent;" +
      "transition:transform .15s ease, background .25s ease, border-color .25s ease;";
    fab.innerHTML =
      '<span class="ym-update-fab-icon" style="font-size:18px;line-height:1">⟳</span>' +
      '<span class="ym-update-fab-text" style="white-space:nowrap">Cek Update</span>';

    fab.addEventListener("mousedown", function () { fab.style.transform = "scale(0.96)"; });
    fab.addEventListener("touchstart", function () { fab.style.transform = "scale(0.96)"; }, { passive: true });
    fab.addEventListener("mouseup", function () { fab.style.transform = ""; });
    fab.addEventListener("mouseleave", function () { fab.style.transform = ""; });
    fab.addEventListener("touchend", function () { fab.style.transform = ""; }, { passive: true });

    fab.addEventListener("click", function () {
      checkUpdate(true, true);
    });

    if (document.body) document.body.appendChild(fab);
    return fab;
  }

  function setFabState(state, label) {
    var fab = document.getElementById("ym-update-fab");
    if (!fab) return;
    var icon = fab.querySelector(".ym-update-fab-icon");
    var text = fab.querySelector(".ym-update-fab-text");
    var bg, border;
    switch (state) {
      case "uptodate":
        bg = "linear-gradient(135deg,#0e3527,#072117)"; border = "rgba(72,214,153,0.55)";
        if (icon) icon.textContent = "✓";
        break;
      case "available":
        bg = "linear-gradient(135deg,#5a3b08,#2d1d04)"; border = "rgba(255,195,66,0.85)";
        if (icon) icon.textContent = "⬆";
        break;
      case "checking":
        bg = "linear-gradient(135deg,#1f2a4a,#0c1226)"; border = "rgba(120,180,255,0.55)";
        if (icon) icon.textContent = "⟳";
        break;
      case "error":
        bg = "linear-gradient(135deg,#3a1010,#1a0606)"; border = "rgba(255,90,90,0.55)";
        if (icon) icon.textContent = "!";
        break;
      default:
        bg = "linear-gradient(135deg,#202940,#0c1220)"; border = "#2c3650";
        if (icon) icon.textContent = "⟳";
    }
    fab.style.background = bg;
    fab.style.borderColor = border;
    if (text && label) text.textContent = label;
  }

  // ====== Update dialog ======
  function showUpdateDialog(meta, opts) {
    opts = opts || {};
    try {
      var prev = document.querySelector(".ym-update-dialog");
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);

      var box = document.createElement("div");
      box.className = "ym-update-dialog";
      box.style.cssText =
        "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:300100;" +
        "background:#0c1220;border:1px solid #2c3650;border-radius:12px;color:#fff;" +
        "padding:18px 20px;max-width:88vw;width:460px;font-family:'Segoe UI',Tahoma,sans-serif;" +
        "box-shadow:0 18px 48px rgba(0,0,0,.6)";

      var name = meta.versionName || ("v" + meta.versionCode);
      var size = fmtSize(meta.sizeBytes);
      var notes = meta.changelog || "";
      var installedName = getInstalledVersionName();
      var installedVC = getInstalledVersionCode();
      var serverVC = parseInt(meta.versionCode, 10) || 0;
      var hasNew = serverVC > installedVC;

      var title = hasNew ? "Versi baru tersedia" : (opts.forceShow ? "Aplikasi sudah versi terbaru" : "");
      var subtitle = "Server: " + escapeHtml(name) +
                     "  ·  Terinstall: " + escapeHtml(installedName) +
                     (size ? "  ·  " + escapeHtml(size) : "");

      var primaryBtn = hasNew
        ? '<button class="ym-update-now" style="padding:9px 16px;border-radius:8px;border:1px solid #ffc342;background:linear-gradient(135deg,#20d6c7,#ffc342);color:#02040d;font-weight:800;cursor:pointer">Update Sekarang</button>'
        : '<button class="ym-update-close" style="padding:9px 16px;border-radius:8px;border:1px solid #2c3650;background:transparent;color:#fff;font-weight:700;cursor:pointer">Tutup</button>';
      var secondaryBtn = hasNew
        ? '<button class="ym-update-later" style="padding:9px 16px;border-radius:8px;border:1px solid #2c3650;background:transparent;color:#fff;font-weight:700;cursor:pointer">Nanti</button>'
        : "";

      box.innerHTML =
        '<div style="font-size:18px;font-weight:800;margin-bottom:6px">' + escapeHtml(title) + '</div>' +
        '<div style="font-size:12px;color:#aab7c8;margin-bottom:12px">' + subtitle + '</div>' +
        (notes ? '<div style="font-size:13px;color:#dce7ef;white-space:pre-wrap;max-height:220px;overflow:auto;background:rgba(0,0,0,.18);padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,.08);margin-bottom:14px">' + escapeHtml(notes) + '</div>' : '') +
        '<div style="display:flex;gap:10px;justify-content:flex-end">' + secondaryBtn + primaryBtn + '</div>';

      document.body.appendChild(box);

      var laterBtn = box.querySelector(".ym-update-later");
      if (laterBtn) laterBtn.addEventListener("click", function () {
        try { lsSet(CACHE_KEY_DISMISSED_VC, String(meta.versionCode || 0)); } catch (e) {}
        if (box.parentNode) box.parentNode.removeChild(box);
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
        if (box.parentNode) box.parentNode.removeChild(box);
      });

      var closeBtn = box.querySelector(".ym-update-close");
      if (closeBtn) closeBtn.addEventListener("click", function () {
        if (box.parentNode) box.parentNode.removeChild(box);
      });
    } catch (e) {}
  }

  function maybeShowDialog(meta, opts) {
    if (!meta || meta.versionCode == null) return false;
    var serverVC = parseInt(meta.versionCode, 10) || 0;
    var installedVC = getInstalledVersionCode();
    var force = opts && opts.forceShow;
    if (serverVC <= installedVC) {
      if (force) showUpdateDialog(meta, opts);
      setFabState("uptodate", "Terbaru: " + (meta.versionName || ("v" + serverVC)));
      return false;
    }
    var dismissedVC = parseInt(lsGet(CACHE_KEY_DISMISSED_VC), 10) || 0;
    setFabState("available", "Update " + (meta.versionName || ("v" + serverVC)));
    if (serverVC === dismissedVC && !force) return false;
    showUpdateDialog(meta, opts);
    return true;
  }

  function withinTTL() {
    var t = parseInt(lsGet(CACHE_KEY_LAST_FETCH), 10) || 0;
    return (Date.now() - t) < TTL_MS;
  }

  function setStatusInSettings(msg) {
    var el = document.getElementById("ym-update-status");
    if (el) el.textContent = msg;
  }

  function checkUpdate(force, forceShow) {
    var url = getEndpointUrl();
    if (!url) return;

    setFabState("checking", "Mengecek...");

    if (!force && withinTTL()) {
      try {
        var cached = JSON.parse(lsGet(CACHE_KEY_LAST_VERSION) || "null");
        if (cached) {
          maybeShowDialog(cached, { forceShow: forceShow });
          var name = cached.versionName || ("v" + cached.versionCode);
          setStatusInSettings("OK (cache) — Server: " + name);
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
      maybeShowDialog(meta, { forceShow: forceShow });
      var name = meta.versionName || ("v" + meta.versionCode);
      var installedVC = getInstalledVersionCode();
      var status = "OK — Server: " + name + " (vc " + meta.versionCode + ")  ·  Terinstall: vc " + installedVC;
      if (parseInt(meta.versionCode, 10) > installedVC) {
        status += "  ·  Update tersedia";
      } else {
        status += "  ·  Sudah versi terbaru";
      }
      setStatusInSettings(status);
    }).catch(function (err) {
      setFabState("error", "Tidak terhubung");
      setStatusInSettings("Tidak terhubung: " + (err && err.message ? err.message : "error"));
    });
  }

  function bindCheckButton() {
    var btn = document.getElementById("ym-check-update-btn");
    if (btn) {
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        checkUpdate(true, true);
      });
    }
  }

  function start() {
    try { ensureFloatingButton(); } catch (e) {}
    try { bindCheckButton(); } catch (e) {}
    setTimeout(function () { checkUpdate(false, false); }, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }

  window.YoyongUpdate = {
    check: function () { checkUpdate(true, true); },
    base: getWorkerBase,
    endpoint: getEndpointUrl
  };
})();
