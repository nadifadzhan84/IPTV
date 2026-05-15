/* Yoyong Masamba TV — Update Notifier
 *
 * Worker-mu (Cloudflare Workers) sudah expose:
 *   GET /api/version  -> JSON metadata APK terbaru
 *
 * Schema response yang di-handle:
 *   {
 *     "versionCode": 9,
 *     "versionName": "9.0.0",
 *     "apkKey": "apks/yoyong-v9.apk",
 *     "url": "/api/download?v=9",     <- relative
 *     "changelog": "...",
 *     "sha256": "...",
 *     "sizeBytes": 6270821,
 *     "releasedAt": "2026-05-14T15:04:18.538Z"
 *   }
 *
 * Tindakan:
 *   - Bandingkan versionCode server dengan BuildConfig.VERSION_CODE app
 *   - Jika lebih tinggi, tampilkan dialog "Versi baru tersedia" dengan changelog
 *   - Tombol Update -> buka downloadUrl via Intent.ACTION_VIEW (Package Installer)
 *   - Tombol Nanti  -> tidak nag lagi sampai versionCode server berubah
 */
(function () {
  "use strict";

  var CACHE_KEY_LAST_FETCH = "ym_update_last_fetch";
  var CACHE_KEY_LAST_VERSION = "ym_update_last_version";
  var CACHE_KEY_DISMISSED_VC = "ym_update_dismissed_version_code";
  var TTL_MS = 6 * 60 * 60 * 1000; // 6h
  var REQ_TIMEOUT_MS = 5000;
  var ENDPOINT_PATH = "/api/version";

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function getWorkerBase() {
    // 1) override dari storage (kalau user pernah set)
    try {
      var override = lsGet("update_worker_base");
      if (override) return override.replace(/\/+$/, "");
    } catch (e) {}
    // 2) AndroidBridge (BuildConfig.WORKER_BASE_URL)
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getWorkerBaseUrl === "function") {
        var b = window.AndroidBridge.getWorkerBaseUrl();
        if (b) return String(b).replace(/\/+$/, "");
      }
    } catch (e) {}
    // 3) hardcoded fallback (production worker)
    return "https://yoyong-update-worker.yoyongmasamba.workers.dev";
  }

  function getEndpointUrl() {
    return getWorkerBase() + ENDPOINT_PATH;
  }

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

  function showUpdateDialog(meta) {
    try {
      // Hapus dialog lama kalau ada
      var prev = document.querySelector(".ym-update-dialog");
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);

      var box = document.createElement("div");
      box.className = "ym-update-dialog";
      box.style.cssText =
        "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:300100;" +
        "background:#0c1220;border:1px solid #2c3650;border-radius:12px;color:#fff;" +
        "padding:18px 20px;max-width:88vw;width:440px;font-family:'Segoe UI',Tahoma,sans-serif;" +
        "box-shadow:0 18px 48px rgba(0,0,0,.6)";

      var name = meta.versionName || ("v" + meta.versionCode);
      var size = fmtSize(meta.sizeBytes);
      var notes = meta.changelog || "";
      var sub = "Versi: " + escapeHtml(name) + (size ? "  ·  " + escapeHtml(size) : "");

      box.innerHTML =
        '<div style="font-size:18px;font-weight:800;margin-bottom:6px">Versi baru tersedia</div>' +
        '<div style="font-size:12px;color:#aab7c8;margin-bottom:12px">' + sub + '</div>' +
        (notes ? '<div style="font-size:13px;color:#dce7ef;white-space:pre-wrap;max-height:200px;overflow:auto;background:rgba(0,0,0,.18);padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,.08);margin-bottom:14px">' + escapeHtml(notes) + '</div>' : '') +
        '<div style="display:flex;gap:10px;justify-content:flex-end">' +
        '  <button class="ym-update-later" style="padding:9px 16px;border-radius:8px;border:1px solid #2c3650;background:transparent;color:#fff;font-weight:700;cursor:pointer">Nanti</button>' +
        '  <button class="ym-update-now" style="padding:9px 16px;border-radius:8px;border:1px solid #ffc342;background:linear-gradient(135deg,#20d6c7,#ffc342);color:#02040d;font-weight:800;cursor:pointer">Update Sekarang</button>' +
        '</div>';

      document.body.appendChild(box);

      box.querySelector(".ym-update-later").addEventListener("click", function () {
        try { lsSet(CACHE_KEY_DISMISSED_VC, String(meta.versionCode || 0)); } catch (e) {}
        if (box.parentNode) box.parentNode.removeChild(box);
      });

      box.querySelector(".ym-update-now").addEventListener("click", function () {
        var url = buildDownloadUrl(meta);
        var fname = meta.apkKey
          ? String(meta.apkKey).split("/").pop()
          : ("yoyong-v" + (meta.versionCode || "x") + ".apk");
        if (url && window.AndroidBridge && typeof window.AndroidBridge.downloadAndInstall === "function") {
          try { window.AndroidBridge.downloadAndInstall(url, fname); } catch (e) {}
        } else if (url && window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === "function") {
          try { window.AndroidBridge.openExternalUrl(url); } catch (e) {}
        } else if (url) {
          try { window.open(url, "_blank"); } catch (e) {}
        }
        if (box.parentNode) box.parentNode.removeChild(box);
      });
    } catch (e) {}
  }

  function maybeShowDialog(meta) {
    if (!meta || meta.versionCode == null) return false;
    var serverVC = parseInt(meta.versionCode, 10) || 0;
    var installedVC = getInstalledVersionCode();
    if (serverVC <= installedVC) return false;
    var dismissedVC = parseInt(lsGet(CACHE_KEY_DISMISSED_VC), 10) || 0;
    if (serverVC === dismissedVC) return false;
    showUpdateDialog(meta);
    return true;
  }

  function withinTTL() {
    var t = parseInt(lsGet(CACHE_KEY_LAST_FETCH), 10) || 0;
    return (Date.now() - t) < TTL_MS;
  }

  function setStatus(msg) {
    var el = document.getElementById("ym-update-status");
    if (el) el.textContent = msg;
  }

  function checkUpdate(force) {
    var url = getEndpointUrl();
    if (!url) return;

    // Pakai cache kalau masih dalam TTL & tidak force
    if (!force && withinTTL()) {
      try {
        var cached = JSON.parse(lsGet(CACHE_KEY_LAST_VERSION) || "null");
        if (cached) {
          var shown = maybeShowDialog(cached);
          var name = cached.versionName || ("v" + cached.versionCode);
          setStatus("OK (cache) — APK terbaru: " + name);
          return;
        }
      } catch (e) {}
    }

    setStatus("Mengecek...");
    fetchWithTimeout(url, REQ_TIMEOUT_MS).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (meta) {
      try {
        lsSet(CACHE_KEY_LAST_FETCH, String(Date.now()));
        lsSet(CACHE_KEY_LAST_VERSION, JSON.stringify(meta));
      } catch (e) {}
      maybeShowDialog(meta);
      var name = meta.versionName || ("v" + meta.versionCode);
      var installedVC = getInstalledVersionCode();
      var status = "OK — Server: " + name + " (vc " + meta.versionCode + ")  ·  Terinstall: vc " + installedVC;
      if (parseInt(meta.versionCode, 10) > installedVC) {
        status += "  ·  Update tersedia";
      } else {
        status += "  ·  Sudah versi terbaru";
      }
      setStatus(status);
    }).catch(function (err) {
      setStatus("Tidak terhubung: " + (err && err.message ? err.message : "error"));
    });
  }

  function bindCheckButton() {
    var btn = document.getElementById("ym-check-update-btn");
    if (btn) {
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        checkUpdate(true);
      });
    }
  }

  function start() {
    try { bindCheckButton(); } catch (e) {}
    // Auto-check 800 ms setelah app load (di setiap entry point)
    setTimeout(function () { checkUpdate(false); }, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }

  // Expose untuk debugging dari devtools
  window.YoyongUpdate = {
    check: function () { checkUpdate(true); },
    base: getWorkerBase,
    endpoint: getEndpointUrl
  };
})();
