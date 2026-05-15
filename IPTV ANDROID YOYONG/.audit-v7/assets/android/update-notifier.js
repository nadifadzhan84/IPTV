/* Yoyong Masamba TV — Update notifier (Cloudflare R2/Worker).
 *
 * Reads a public Update_Manifest JSON and:
 *   1) Notifies user when a newer APK versionCode is published.
 *   2) Auto-downloads & caches the default IPTV playlist when version/checksum changes.
 *
 * Manifest schema (example):
 * {
 *   "apk":      { "latestVersionCode": 7, "latestVersionName": "7.0.0",
 *                 "downloadUrl": "https://.../Yoyong-Masamba-TV_v7.apk",
 *                 "releaseNotes": "..." },
 *   "playlist": { "version": "2026-01-06",
 *                 "url": "https://.../IPTV%20INDONESIA.m3u",
 *                 "checksum": "<sha256-hex>" }
 * }
 *
 * Configuration order:
 *   1) chrome.storage.local.update_manifest_url (override)
 *   2) AndroidBridge.getWorkerBaseUrl() + "/manifest.json"
 *   3) Skip silently if neither is set.
 */
(function () {
  "use strict";

  var CACHE_KEY_LAST_FETCH = "ym_update_last_fetch";
  var CACHE_KEY_LAST_MANIFEST = "ym_update_last_manifest";
  var CACHE_KEY_DISMISSED_VC = "ym_update_dismissed_version_code";
  var CACHE_KEY_PLAYLIST_VERSION = "ym_default_playlist_version";
  var CACHE_KEY_PLAYLIST_CHECKSUM = "ym_default_playlist_checksum";
  var TTL_MS = 6 * 60 * 60 * 1000; // 6h
  var REQ_TIMEOUT_MS = 5000;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function getManifestUrl() {
    // 1) override from storage
    try {
      var override = lsGet("update_manifest_url");
      if (override) return override;
    } catch (e) {}
    // 2) AndroidBridge
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getWorkerBaseUrl === "function") {
        var base = window.AndroidBridge.getWorkerBaseUrl();
        if (base) {
          return base.replace(/\/+$/, "") + "/manifest.json";
        }
      }
    } catch (e) {}
    return null;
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
        if (ctrl) ctrl.abort();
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

  function showToast(msg) {
    try {
      var prev = document.querySelector(".ym-toast.ym-update");
      if (prev) prev.parentNode.removeChild(prev);
      var t = document.createElement("div");
      t.className = "ym-toast ym-update";
      t.textContent = msg;
      document.body && document.body.appendChild(t);
      setTimeout(function () { t.classList.add("show"); }, 10);
      setTimeout(function () {
        t.classList.remove("show");
        setTimeout(function () { try { t.parentNode.removeChild(t); } catch (e) {} }, 280);
      }, 3200);
    } catch (e) {}
  }

  function showUpdateDialog(manifest) {
    try {
      var box = document.createElement("div");
      box.className = "ym-update-dialog";
      box.style.cssText =
        "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:300100;" +
        "background:#0c1220;border:1px solid #2c3650;border-radius:12px;color:#fff;" +
        "padding:18px 20px;max-width:88vw;width:420px;font-family:'Segoe UI',Tahoma,sans-serif;" +
        "box-shadow:0 18px 48px rgba(0,0,0,.6)";
      var name = (manifest.apk && manifest.apk.latestVersionName) || "baru";
      var notes = (manifest.apk && manifest.apk.releaseNotes) || "";
      box.innerHTML =
        '<div style="font-size:18px;font-weight:800;margin-bottom:8px">Versi baru tersedia: ' + escapeHtml(name) + '</div>' +
        (notes ? '<div style="font-size:13px;color:#aab7c8;white-space:pre-wrap;margin:8px 0 14px">' + escapeHtml(notes) + '</div>' : '<div style="height:8px"></div>') +
        '<div style="display:flex;gap:10px;justify-content:flex-end">' +
        '  <button class="ym-update-later" style="padding:8px 14px;border-radius:8px;border:1px solid #2c3650;background:transparent;color:#fff;font-weight:700">Nanti</button>' +
        '  <button class="ym-update-now" style="padding:8px 14px;border-radius:8px;border:1px solid #ffc342;background:linear-gradient(135deg,#20d6c7,#ffc342);color:#02040d;font-weight:800">Update Sekarang</button>' +
        '</div>';
      document.body.appendChild(box);

      box.querySelector(".ym-update-later").addEventListener("click", function () {
        try {
          lsSet(CACHE_KEY_DISMISSED_VC, String((manifest.apk && manifest.apk.latestVersionCode) || 0));
        } catch (e) {}
        try { box.parentNode.removeChild(box); } catch (e) {}
      });
      box.querySelector(".ym-update-now").addEventListener("click", function () {
        var url = manifest.apk && manifest.apk.downloadUrl;
        if (url && window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === "function") {
          try { window.AndroidBridge.openExternalUrl(url); } catch (e) {}
        } else if (url) {
          try { window.open(url, "_blank"); } catch (e) {}
        }
        try { box.parentNode.removeChild(box); } catch (e) {}
      });
    } catch (e) {}
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function maybeShowApkDialog(manifest) {
    if (!manifest || !manifest.apk) return;
    var latest = parseInt(manifest.apk.latestVersionCode, 10) || 0;
    var installed = getInstalledVersionCode();
    if (latest <= installed) return;
    var dismissed = parseInt(lsGet(CACHE_KEY_DISMISSED_VC), 10) || 0;
    if (latest === dismissed) return;
    showUpdateDialog(manifest);
  }

  function maybeUpdatePlaylist(manifest) {
    if (!manifest || !manifest.playlist) return Promise.resolve();
    var newVersion = String(manifest.playlist.version || "");
    var newChecksum = String(manifest.playlist.checksum || "");
    var oldVersion = lsGet(CACHE_KEY_PLAYLIST_VERSION);
    var oldChecksum = lsGet(CACHE_KEY_PLAYLIST_CHECKSUM);
    if (oldVersion === newVersion && oldChecksum === newChecksum) {
      return Promise.resolve();
    }
    var url = manifest.playlist.url;
    if (!url) return Promise.resolve();
    return fetchWithTimeout(url, REQ_TIMEOUT_MS).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text().then(function (txt) {
        try {
          if (window.AndroidBridge && typeof window.AndroidBridge.savePlaylistText === "function") {
            window.AndroidBridge.savePlaylistText("default", txt);
          } else {
            lsSet("ym_default_playlist_text", txt);
          }
        } catch (e) {}
        lsSet(CACHE_KEY_PLAYLIST_VERSION, newVersion);
        lsSet(CACHE_KEY_PLAYLIST_CHECKSUM, newChecksum);
        showToast("Playlist diperbarui");
      });
    }).catch(function () { /* silent */ });
  }

  function withinTTL() {
    var t = parseInt(lsGet(CACHE_KEY_LAST_FETCH), 10) || 0;
    return (Date.now() - t) < TTL_MS;
  }

  function checkUpdate(force) {
    var url = getManifestUrl();
    if (!url) return;
    if (!force && withinTTL()) {
      try {
        var cached = JSON.parse(lsGet(CACHE_KEY_LAST_MANIFEST) || "null");
        if (cached) {
          maybeShowApkDialog(cached);
          maybeUpdatePlaylist(cached);
        }
      } catch (e) {}
      return;
    }
    fetchWithTimeout(url, REQ_TIMEOUT_MS).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (manifest) {
      try {
        lsSet(CACHE_KEY_LAST_FETCH, String(Date.now()));
        lsSet(CACHE_KEY_LAST_MANIFEST, JSON.stringify(manifest));
      } catch (e) {}
      maybeShowApkDialog(manifest);
      maybeUpdatePlaylist(manifest);
      var statusEl = document.getElementById("ym-update-status");
      if (statusEl) {
        var apk = manifest.apk || {};
        statusEl.textContent = "OK — APK: " + (apk.latestVersionName || "?") + " · Playlist: " + ((manifest.playlist && manifest.playlist.version) || "?");
      }
    }).catch(function () {
      var statusEl = document.getElementById("ym-update-status");
      if (statusEl) statusEl.textContent = "Tidak terhubung";
    });
  }

  function bindCheckButton() {
    var btn = document.getElementById("ym-check-update-btn");
    if (btn) {
      btn.addEventListener("click", function () { checkUpdate(true); });
    }
  }

  function start() {
    try { bindCheckButton(); } catch (e) {}
    setTimeout(function () { checkUpdate(false); }, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }

  window.YoyongUpdate = {
    check: function () { checkUpdate(true); }
  };
})();
