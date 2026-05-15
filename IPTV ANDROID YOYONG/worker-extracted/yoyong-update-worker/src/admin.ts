/**
 * Admin dashboard handler. Halaman HTML simple yang dilindungi
 * cookie session, hosting di worker yang sama.
 *
 *   GET  /admin/login          -> form login
 *   POST /admin/login          -> verify password -> set cookie -> redirect
 *   GET  /admin                -> dashboard (butuh cookie)
 *   POST /admin/upload-playlist -> multipart, simpan playlist baru ke KV
 *   POST /admin/upload-apk      -> multipart, upload APK ke R2 + update KV
 *   POST /admin/logout         -> clear cookie -> redirect ke login
 */

import type { Env } from "./index";
import {
  buildClearSessionCookie,
  buildSessionSetCookie,
  createSessionCookie,
  isAdminAuthenticated,
} from "./auth";

const KV_KEY_PLAYLIST = "playlist:m3u";
const KV_KEY_PLAYLIST_META = "playlist:meta";
const KV_KEY_VERSION = "version:current";

interface VersionInfo {
  versionCode: number;
  versionName: string;
  apkKey: string;
  url: string;
  changelog: string;
  sha256?: string;
  sizeBytes?: number;
  releasedAt: string;
}

interface PlaylistMeta {
  hash: string;
  updatedAt: string;
  channels: number;
  sizeBytes: number;
}

const CSS = `
:root { color-scheme: light dark; }
body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  max-width: 760px; margin: 0 auto; padding: 1.25rem; line-height: 1.5; }
h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
h2 { font-size: 1.05rem; margin: 1.5rem 0 0.5rem; padding-bottom: 0.25rem;
  border-bottom: 1px solid color-mix(in oklab, currentColor 18%, transparent); }
.muted { color: color-mix(in oklab, currentColor 60%, transparent); font-size: 0.9rem; }
.card { border: 1px solid color-mix(in oklab, currentColor 15%, transparent);
  border-radius: 8px; padding: 1rem; margin-bottom: 1rem; }
.row { display: grid; grid-template-columns: 130px 1fr; gap: 0.35rem 0.75rem; align-items: baseline; }
.row dt { font-weight: 600; color: color-mix(in oklab, currentColor 75%, transparent); }
.row dd { margin: 0; word-break: break-all; }
form { display: grid; gap: 0.75rem; }
label { display: grid; gap: 0.25rem; font-weight: 600; }
input, textarea { font: inherit; padding: 0.5rem 0.6rem; border-radius: 6px;
  border: 1px solid color-mix(in oklab, currentColor 25%, transparent);
  background: color-mix(in oklab, Canvas 96%, currentColor 4%); color: inherit; }
input[type=file] { padding: 0.25rem; }
button { font: inherit; font-weight: 600; padding: 0.55rem 1rem; border-radius: 6px;
  border: 1px solid transparent; background: #2563eb; color: white; cursor: pointer; }
button.secondary { background: transparent; color: inherit;
  border-color: color-mix(in oklab, currentColor 30%, transparent); }
button:hover { filter: brightness(1.08); }
.flash { padding: 0.6rem 0.8rem; border-radius: 6px; margin-bottom: 1rem; }
.flash.ok { background: color-mix(in oklab, #16a34a 18%, Canvas); border: 1px solid #16a34a; }
.flash.err { background: color-mix(in oklab, #dc2626 18%, Canvas); border: 1px solid #dc2626; }
.history li { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.85rem; }
.topbar { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
.topbar form { display: inline; }
.topbar button { background: transparent; color: inherit; padding: 0.25rem 0.6rem;
  border: 1px solid color-mix(in oklab, currentColor 25%, transparent); }
code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: color-mix(in oklab, currentColor 8%, transparent);
  padding: 0.05rem 0.35rem; border-radius: 4px; }
`;

function htmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlPage(title: string, body: string): Response {
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${htmlEscape(title)}</title>
<style>${CSS}</style>
</head>
<body>${body}</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
    },
  });
}

function redirect(location: string, extraHeaders: Record<string, string> = {}): Response {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store", ...extraHeaders },
  });
}

function loginPage(error?: string, redirectTo = "/admin"): Response {
  const body = `
<h1>Yoyong Admin</h1>
<p class="muted">Masuk dengan ADMIN_TOKEN untuk update playlist & APK.</p>
${error ? `<div class="flash err">${htmlEscape(error)}</div>` : ""}
<form method="post" action="/admin/login" autocomplete="off">
  <input type="hidden" name="next" value="${htmlEscape(redirectTo)}">
  <label>
    Password (ADMIN_TOKEN)
    <input type="password" name="password" autofocus required>
  </label>
  <button type="submit">Masuk</button>
</form>
`;
  return htmlPage("Yoyong Admin · Login", body);
}

async function readVersion(env: Env): Promise<VersionInfo> {
  const stored = await env.YOYONG_KV.get<VersionInfo>(KV_KEY_VERSION, "json");
  if (stored) return stored;
  const versionCode = Number(env.DEFAULT_VERSION_CODE || "1");
  return {
    versionCode,
    versionName: env.DEFAULT_VERSION_NAME || `${versionCode}.0.0`,
    apkKey: env.DEFAULT_APK_KEY || `apks/yoyong-v${versionCode}.apk`,
    url: "/api/download",
    changelog: "",
    releasedAt: new Date(0).toISOString(),
  };
}

async function readPlaylistMeta(env: Env): Promise<PlaylistMeta | null> {
  const meta = await env.YOYONG_KV.get<{ hash: string; updatedAt: string }>(
    KV_KEY_PLAYLIST_META,
    "json"
  );
  if (!meta) return null;
  const playlist = await env.YOYONG_KV.get(KV_KEY_PLAYLIST);
  if (!playlist) return null;
  const channels = (playlist.match(/^#EXTINF:/gm) || []).length;
  return { ...meta, channels, sizeBytes: new TextEncoder().encode(playlist).byteLength };
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function fmtDate(iso: string): string {
  if (!iso || iso.startsWith("1970-")) return "—";
  return new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

async function dashboardPage(env: Env, flash?: { type: "ok" | "err"; msg: string }): Promise<Response> {
  const [version, playlistMeta, list] = await Promise.all([
    readVersion(env),
    readPlaylistMeta(env),
    env.YOYONG_R2.list({ prefix: "apks/", limit: 100 }),
  ]);

  const apkObjects = list.objects
    .slice()
    .sort((a, b) => b.uploaded.getTime() - a.uploaded.getTime());

  const body = `
<div class="topbar">
  <div>
    <h1>Yoyong Admin</h1>
    <p class="muted">Dashboard upload playlist & APK.</p>
  </div>
  <form method="post" action="/admin/logout">
    <button type="submit" class="secondary">Logout</button>
  </form>
</div>

${flash ? `<div class="flash ${flash.type}">${htmlEscape(flash.msg)}</div>` : ""}

<h2>Versi aktif</h2>
<div class="card">
  <dl class="row">
    <dt>versionCode</dt><dd><code>${version.versionCode}</code></dd>
    <dt>versionName</dt><dd>${htmlEscape(version.versionName)}</dd>
    <dt>changelog</dt><dd>${htmlEscape(version.changelog || "—")}</dd>
    <dt>released</dt><dd>${fmtDate(version.releasedAt)}</dd>
    <dt>size</dt><dd>${version.sizeBytes ? fmtBytes(version.sizeBytes) : "—"}</dd>
    <dt>sha256</dt><dd><code>${htmlEscape(version.sha256 || "—")}</code></dd>
    <dt>download URL</dt><dd><a href="/api/download" target="_blank">/api/download</a></dd>
  </dl>
</div>

<h2>Playlist M3U</h2>
<div class="card">
  ${
    playlistMeta
      ? `<dl class="row">
          <dt>hash</dt><dd><code>${htmlEscape(playlistMeta.hash)}</code></dd>
          <dt>updated</dt><dd>${fmtDate(playlistMeta.updatedAt)}</dd>
          <dt>channels</dt><dd>${playlistMeta.channels}</dd>
          <dt>size</dt><dd>${fmtBytes(playlistMeta.sizeBytes)}</dd>
          <dt>URL aplikasi</dt><dd><a href="/api/playlist.m3u" target="_blank">/api/playlist.m3u</a></dd>
        </dl>`
      : `<p class="muted">Playlist belum di-seed. Upload file .m3u di bawah.</p>`
  }
  <form method="post" action="/admin/upload-playlist" enctype="multipart/form-data">
    <label>
      File playlist (.m3u)
      <input type="file" name="file" accept=".m3u,audio/x-mpegurl,text/plain" required>
    </label>
    <button type="submit">Upload playlist</button>
  </form>
</div>

<h2>Release APK baru</h2>
<div class="card">
  <form method="post" action="/admin/upload-apk" enctype="multipart/form-data">
    <label>
      File APK (.apk, maks ~95 MB)
      <input type="file" name="file" accept=".apk,application/vnd.android.package-archive" required>
    </label>
    <label>
      versionCode (integer, naik tiap rilis)
      <input type="number" name="versionCode" min="1" step="1" required>
    </label>
    <label>
      versionName (mis. 5.0.0)
      <input type="text" name="versionName" placeholder="5.0.0" required>
    </label>
    <label>
      Changelog (tampil di dialog update aplikasi)
      <textarea name="changelog" rows="3" placeholder="Tambah channel ..."></textarea>
    </label>
    <button type="submit">Release APK</button>
  </form>
</div>

<h2>History versi APK di R2</h2>
<div class="card">
  ${
    apkObjects.length === 0
      ? `<p class="muted">Belum ada APK di R2.</p>`
      : `<ul class="history">${apkObjects
          .map(
            (o) =>
              `<li><code>${htmlEscape(o.key)}</code> · ${fmtBytes(o.size)} · ${fmtDate(
                o.uploaded.toISOString()
              )}${o.customMetadata?.versionName ? ` · v${htmlEscape(o.customMetadata.versionName)}` : ""}</li>`
          )
          .join("")}</ul>`
  }
</div>

<p class="muted">API contract (untuk script CI / curl): <code>POST /api/admin/playlist</code> · <code>POST /api/admin/release</code> · <code>GET /api/admin/list</code>. Tetap pakai header <code>Authorization: Bearer ADMIN_TOKEN</code>.</p>
`;
  return htmlPage("Yoyong Admin · Dashboard", body);
}

interface UploadedFile {
  name: string;
  size: number;
  type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

function isUploadedFile(v: unknown): v is UploadedFile {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as { arrayBuffer?: unknown }).arrayBuffer === "function"
  );
}

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- upload APK neon page ----------

const NEON_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;600;700;800;900&family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');

*{margin:0;padding:0;box-sizing:border-box}

:root{
  --bg:#06060e;--surface:#0c0c1a;--surface2:#111128;
  --cyan:#00f0ff;--magenta:#ff00e5;--purple:#8b5cf6;--green:#00ff88;
  --white:#e0e0f0;--muted:#6b6b8a;--border:#1e1e3a;
  --glow-cyan:0 0 20px rgba(0,240,255,.3),0 0 60px rgba(0,240,255,.1);
  --glow-magenta:0 0 20px rgba(255,0,229,.3),0 0 60px rgba(255,0,229,.1);
}

body{
  font-family:'Inter',system-ui,-apple-system,sans-serif;
  background:var(--bg);color:var(--white);min-height:100vh;overflow-x:hidden;
}

body::before{
  content:'';position:fixed;inset:0;
  background-image:linear-gradient(rgba(0,240,255,.03) 1px,transparent 1px),linear-gradient(90deg,rgba(0,240,255,.03) 1px,transparent 1px);
  background-size:60px 60px;pointer-events:none;z-index:0;
}

body::after{
  content:'';position:fixed;width:600px;height:600px;border-radius:50%;
  background:radial-gradient(circle,rgba(0,240,255,.06) 0%,transparent 70%);
  top:-200px;right:-200px;pointer-events:none;z-index:0;
  animation:orbFloat 8s ease-in-out infinite;
}

@keyframes orbFloat{
  0%,100%{transform:translate(0,0) scale(1)}
  33%{transform:translate(-40px,30px) scale(1.05)}
  66%{transform:translate(20px,-20px) scale(.95)}
}

.container{max-width:720px;margin:0 auto;padding:2rem 1.5rem;position:relative;z-index:1}

.header{text-align:center;margin-bottom:2.5rem;padding-top:1rem}

.logo-icon{
  width:64px;height:64px;margin:0 auto 1rem;
  background:linear-gradient(135deg,var(--cyan),var(--magenta));
  border-radius:16px;display:flex;align-items:center;justify-content:center;
  font-size:28px;box-shadow:var(--glow-cyan);animation:logoPulse 3s ease-in-out infinite;
}

@keyframes logoPulse{
  0%,100%{box-shadow:var(--glow-cyan)}
  50%{box-shadow:var(--glow-magenta)}
}

.header h1{
  font-family:'Orbitron',sans-serif;font-size:1.8rem;font-weight:800;
  background:linear-gradient(135deg,var(--cyan),var(--magenta),var(--purple));
  -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
  letter-spacing:2px;text-transform:uppercase;
}

.header .subtitle{color:var(--muted);font-size:.9rem;margin-top:.5rem;font-family:'JetBrains Mono',monospace}

.card{
  background:var(--surface);border:1px solid var(--border);border-radius:16px;
  padding:1.75rem;margin-bottom:1.5rem;position:relative;overflow:hidden;
  transition:border-color .3s,box-shadow .3s;
}

.card::before{
  content:'';position:absolute;top:0;left:0;right:0;height:1px;
  background:linear-gradient(90deg,transparent,var(--cyan),var(--magenta),transparent);opacity:.5;
}

.card:hover{border-color:var(--cyan);box-shadow:0 0 30px rgba(0,240,255,.05)}

.card-header{display:flex;align-items:center;gap:.6rem;margin-bottom:1.25rem}

.card-header .icon{
  width:36px;height:36px;border-radius:10px;display:flex;align-items:center;
  justify-content:center;font-size:18px;
}

.card-header .icon.cyan{background:rgba(0,240,255,.1);color:var(--cyan)}
.card-header .icon.magenta{background:rgba(255,0,229,.1);color:var(--magenta)}
.card-header .icon.green{background:rgba(0,255,136,.1);color:var(--green)}

.card-header h2{
  font-family:'Orbitron',sans-serif;font-size:.95rem;font-weight:600;
  letter-spacing:1px;text-transform:uppercase;
}

.upload-zone{
  border:2px dashed var(--border);border-radius:12px;padding:2.5rem 1.5rem;
  text-align:center;cursor:pointer;transition:all .3s;background:var(--surface2);
}

.upload-zone:hover,.upload-zone.drag-over{
  border-color:var(--cyan);background:rgba(0,240,255,.03);
  box-shadow:inset 0 0 40px rgba(0,240,255,.03);
}

.upload-zone .upload-icon{font-size:48px;margin-bottom:.75rem;display:block}
.upload-zone .upload-text{font-family:'JetBrains Mono',monospace;font-size:.85rem;color:var(--muted)}
.upload-zone .upload-text strong{color:var(--cyan);font-weight:600}
.upload-zone .file-info{margin-top:.75rem;font-size:.8rem;color:var(--muted)}

.file-selected{
  display:none;align-items:center;gap:.75rem;padding:.75rem 1rem;
  background:rgba(0,240,255,.05);border:1px solid rgba(0,240,255,.2);
  border-radius:10px;margin-top:1rem;
}

.file-selected.visible{display:flex}
.file-selected .file-icon{font-size:24px}
.file-selected .file-details{flex:1;min-width:0}
.file-selected .file-name{font-weight:600;font-size:.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.file-selected .file-size{font-size:.75rem;color:var(--muted);font-family:'JetBrains Mono',monospace}
.file-selected .file-remove{background:none;border:none;color:var(--magenta);cursor:pointer;font-size:18px;padding:4px;line-height:1;opacity:.7;transition:opacity .2s}
.file-selected .file-remove:hover{opacity:1}

.form-group{margin-bottom:1rem}

.form-group label{
  display:block;font-family:'JetBrains Mono',monospace;font-size:.75rem;font-weight:500;
  color:var(--muted);margin-bottom:.4rem;text-transform:uppercase;letter-spacing:1px;
}

.form-group input,.form-group textarea{
  width:100%;padding:.7rem .9rem;background:var(--surface2);border:1px solid var(--border);
  border-radius:10px;color:var(--white);font-family:'Inter',sans-serif;font-size:.9rem;
  transition:all .3s;outline:none;
}

.form-group input:focus,.form-group textarea:focus{
  border-color:var(--cyan);box-shadow:0 0 0 3px rgba(0,240,255,.08);
}

.form-group textarea{resize:vertical;min-height:80px}
.form-group input::placeholder,.form-group textarea::placeholder{color:var(--muted);opacity:.5}

.form-row{display:grid;grid-template-columns:1fr 1fr;gap:1rem}

.btn{
  display:inline-flex;align-items:center;justify-content:center;gap:.5rem;
  padding:.75rem 1.5rem;border:none;border-radius:12px;
  font-family:'Orbitron',sans-serif;font-size:.8rem;font-weight:600;
  letter-spacing:1px;text-transform:uppercase;cursor:pointer;transition:all .3s;
}

.btn-primary{
  width:100%;background:linear-gradient(135deg,var(--cyan),var(--magenta));
  color:#fff;box-shadow:var(--glow-cyan);
}

.btn-primary:hover{box-shadow:var(--glow-magenta);transform:translateY(-1px)}
.btn-primary:active{transform:translateY(0)}
.btn-primary:disabled{opacity:.4;cursor:not-allowed;transform:none;box-shadow:none}

.btn-secondary{background:transparent;border:1px solid var(--border);color:var(--white)}
.btn-secondary:hover{border-color:var(--cyan);background:rgba(0,240,255,.05)}
.btn-sm{padding:.45rem .9rem;font-size:.7rem}

.flash{
  padding:.8rem 1rem;border-radius:10px;margin-bottom:1.25rem;
  font-size:.85rem;font-family:'JetBrains Mono',monospace;
  animation:slideDown .3s ease-out;
}

@keyframes slideDown{
  from{opacity:0;transform:translateY(-10px)}
  to{opacity:1;transform:translateY(0)}
}

.flash.success{background:rgba(0,255,136,.08);border:1px solid rgba(0,255,136,.3);color:var(--green)}
.flash.error{background:rgba(255,0,229,.08);border:1px solid rgba(255,0,229,.3);color:var(--magenta)}

.progress-container{display:none;margin-top:1rem}
.progress-container.visible{display:block}

.progress-bar{height:4px;background:var(--border);border-radius:2px;overflow:hidden}
.progress-bar .fill{height:100%;background:linear-gradient(90deg,var(--cyan),var(--magenta));border-radius:2px;width:0%;transition:width .3s;animation:shimmer 1.5s infinite}

@keyframes shimmer{
  0%{opacity:1}50%{opacity:.6}100%{opacity:1}
}

.progress-text{font-family:'JetBrains Mono',monospace;font-size:.7rem;color:var(--muted);margin-top:.4rem;text-align:center}

.version-badge{
  display:inline-flex;align-items:center;gap:.4rem;padding:.3rem .7rem;
  background:rgba(0,240,255,.08);border:1px solid rgba(0,240,255,.2);
  border-radius:20px;font-family:'JetBrains Mono',monospace;font-size:.75rem;color:var(--cyan);
}

.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:.75rem}

.info-item{
  background:var(--surface2);border:1px solid var(--border);border-radius:10px;
  padding:.75rem 1rem;
}

.info-item .label{font-family:'JetBrains Mono',monospace;font-size:.65rem;color:var(--muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:.25rem}
.info-item .value{font-size:.95rem;font-weight:600}
.info-item .value.code{font-family:'JetBrains Mono',monospace;font-size:.8rem;color:var(--cyan)}

.back-link{display:inline-flex;align-items:center;gap:.4rem;color:var(--muted);text-decoration:none;font-size:.8rem;font-family:'JetBrains Mono',monospace;margin-bottom:1rem;transition:color .2s}
.back-link:hover{color:var(--cyan)}
`;

function neonPage(title: string, body: string): Response {
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${htmlEscape(title)}</title>
<style>${NEON_CSS}</style>
</head>
<body>
<div class="container">${body}</div>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
    },
  });
}

async function uploadApkPage(env: Env, flash?: { type: "success" | "error"; msg: string }): Promise<Response> {
  const version = await readVersion(env);

  const body = `
<a href="/admin" class="back-link">\u2190 Kembali ke Dashboard</a>

<div class="header">
  <div class="logo-icon">\u{1F4E6}</div>
  <h1>Upload APK</h1>
  <p class="subtitle">Release versi baru Yoyong Masamba TV</p>
</div>

${flash ? `<div class="flash ${flash.type}">${htmlEscape(flash.msg)}</div>` : ""}

<div class="card">
  <div class="card-header">
    <div class="icon cyan">\u{1F4CA}</div>
    <h2>Versi Saat Ini</h2>
  </div>
  <div class="info-grid">
    <div class="info-item">
      <div class="label">Version Code</div>
      <div class="value code">${version.versionCode}</div>
    </div>
    <div class="info-item">
      <div class="label">Version Name</div>
      <div class="value">${htmlEscape(version.versionName)}</div>
    </div>
    <div class="info-item">
      <div class="label">Ukuran</div>
      <div class="value">${version.sizeBytes ? fmtBytes(version.sizeBytes) : "\u2014"}</div>
    </div>
    <div class="info-item">
      <div class="label">Dirilis</div>
      <div class="value">${fmtDate(version.releasedAt)}</div>
    </div>
  </div>
</div>

<div class="card">
  <div class="card-header">
    <div class="icon magenta">\u{1F680}</div>
    <h2>Release APK Baru</h2>
  </div>
  <form id="upload-form" method="post" action="/admin/upload-apk" enctype="multipart/form-data">
    <div class="upload-zone" id="drop-zone">
      <span class="upload-icon">\u{1F4E4}</span>
      <p class="upload-text">Drag & drop APK di sini atau <strong>klik untuk pilih file</strong></p>
      <p class="file-info">Maksimal 95 MB \u2022 .apk</p>
      <input type="file" id="file-input" name="file" accept=".apk,application/vnd.android.package-archive" required style="display:none">
    </div>
    <div class="file-selected" id="file-selected">
      <span class="file-icon">\u{1F4E6}</span>
      <div class="file-details">
        <div class="file-name" id="file-name"></div>
        <div class="file-size" id="file-size"></div>
      </div>
      <button type="button" class="file-remove" id="file-remove">\u2715</button>
    </div>
    <div class="form-row" style="margin-top:1rem">
      <div class="form-group">
        <label>Version Code</label>
        <input type="number" name="versionCode" id="versionCode" min="1" step="1" placeholder="${version.versionCode + 1}" required>
      </div>
      <div class="form-group">
        <label>Version Name</label>
        <input type="text" name="versionName" id="versionName" placeholder="mis. ${(version.versionCode + 1)}.0.0" required>
      </div>
    </div>
    <div class="form-group">
      <label>Changelog</label>
      <textarea name="changelog" id="changelog" rows="3" placeholder="Tulis catatan perubahan versi ini..."></textarea>
    </div>
    <button type="submit" class="btn btn-primary" id="submit-btn">
      \u{1F680} Release APK
    </button>
    <div class="progress-container" id="progress-container">
      <div class="progress-bar"><div class="fill" id="progress-fill"></div></div>
      <p class="progress-text" id="progress-text">Mengupload...</p>
    </div>
  </form>
</div>

<script>
(function(){
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const fileSelected = document.getElementById('file-selected');
  const fileName = document.getElementById('file-name');
  const fileSize = document.getElementById('file-size');
  const fileRemove = document.getElementById('file-remove');
  const form = document.getElementById('upload-form');
  const submitBtn = document.getElementById('submit-btn');
  const progressContainer = document.getElementById('progress-container');
  const progressFill = document.getElementById('progress-fill');
  const progressText = document.getElementById('progress-text');

  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(2) + ' MB';
  }

  function showFile(file) {
    fileName.textContent = file.name;
    fileSize.textContent = fmtSize(file.size);
    fileSelected.classList.add('visible');
    dropZone.style.display = 'none';
  }

  function clearFile() {
    fileInput.value = '';
    fileSelected.classList.remove('visible');
    dropZone.style.display = '';
  }

  dropZone.addEventListener('click', function(){ fileInput.click(); });
  fileInput.addEventListener('change', function(){
    if (this.files && this.files[0]) showFile(this.files[0]);
  });
  fileRemove.addEventListener('click', function(e){ e.stopPropagation(); clearFile(); });

  dropZone.addEventListener('dragover', function(e){ e.preventDefault(); this.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', function(){ this.classList.remove('drag-over'); });
  dropZone.addEventListener('drop', function(e){
    e.preventDefault();
    this.classList.remove('drag-over');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      fileInput.files = e.dataTransfer.files;
      showFile(e.dataTransfer.files[0]);
    }
  });

  form.addEventListener('submit', function(){
    submitBtn.disabled = true;
    submitBtn.textContent = 'Mengupload...';
    progressContainer.classList.add('visible');
    progressFill.style.width = '30%';
    progressText.textContent = 'Mengupload APK ke server...';
    setTimeout(function(){
      progressFill.style.width = '70%';
      progressText.textContent = 'Memproses...';
    }, 800);
  });
})();
</script>
`;
  return neonPage("Upload APK \u2022 Yoyong Admin", body);
}

// ---------- entry ----------

export async function handleAdmin(request: Request, env: Env, path: string): Promise<Response> {
  const method = request.method.toUpperCase();

  // Login (tidak butuh auth)
  if (path === "/admin/login") {
    if (method === "GET") return loginPage();
    if (method === "POST") return handleLoginPost(request, env);
  }

  // Logout
  if (path === "/admin/logout" && method === "POST") {
    return redirect("/admin/login", { "set-cookie": buildClearSessionCookie() });
  }

  // Semua sisanya wajib auth
  const authed = await isAdminAuthenticated(request, env.ADMIN_TOKEN);
  if (!authed) return redirect(`/admin/login?next=${encodeURIComponent(path)}`);

  if (path === "/admin" && method === "GET") return dashboardPage(env);
  if (path === "/admin/upload-playlist" && method === "POST") return handleUploadPlaylist(request, env);
  if (path === "/admin/upload-apk" && method === "GET") return uploadApkPage(env);
  if (path === "/admin/upload-apk" && method === "POST") return handleUploadApk(request, env);

  return new Response("not found", { status: 404 });
}

async function handleLoginPost(request: Request, env: Env): Promise<Response> {
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/admin");
  if (!password || password !== env.ADMIN_TOKEN) {
    return loginPage("Password salah.", next);
  }
  const cookie = await createSessionCookie(env.ADMIN_TOKEN);
  // Pastikan `next` adalah relative path (tidak open redirect)
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
  return redirect(safeNext, { "set-cookie": buildSessionSetCookie(cookie) });
}

async function handleUploadPlaylist(request: Request, env: Env): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch (e) {
    return dashboardPage(env, { type: "err", msg: `Gagal parse form: ${(e as Error).message}` });
  }
  const file = form.get("file");
  if (!isUploadedFile(file)) {
    return dashboardPage(env, { type: "err", msg: "File playlist tidak ditemukan." });
  }
  const buf = await file.arrayBuffer();
  if (buf.byteLength === 0) {
    return dashboardPage(env, { type: "err", msg: "File playlist kosong." });
  }
  const text = new TextDecoder().decode(buf);
  if (!text.trimStart().startsWith("#EXTM3U")) {
    return dashboardPage(env, {
      type: "err",
      msg: "File harus diawali #EXTM3U (format M3U valid).",
    });
  }
  const hash = (await sha256Hex(buf)).slice(0, 16);
  const updatedAt = new Date().toISOString();
  await Promise.all([
    env.YOYONG_KV.put(KV_KEY_PLAYLIST, text),
    env.YOYONG_KV.put(KV_KEY_PLAYLIST_META, JSON.stringify({ hash, updatedAt })),
  ]);
  return dashboardPage(env, {
    type: "ok",
    msg: `Playlist berhasil di-update. hash=${hash}, ${buf.byteLength} bytes.`,
  });
}

async function handleUploadApk(request: Request, env: Env): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch (e) {
    return uploadApkPage(env, { type: "error", msg: `Gagal parse form: ${(e as Error).message}` });
  }
  const file = form.get("file");
  const versionCodeRaw = String(form.get("versionCode") ?? "");
  const versionName = String(form.get("versionName") ?? "").trim();
  const changelog = String(form.get("changelog") ?? "").trim();
  if (!isUploadedFile(file)) {
    return uploadApkPage(env, { type: "error", msg: "File APK tidak ditemukan." });
  }
  const versionCode = Number(versionCodeRaw);
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    return uploadApkPage(env, { type: "error", msg: "versionCode harus integer > 0." });
  }
  if (!versionName) {
    return uploadApkPage(env, { type: "error", msg: "versionName wajib diisi." });
  }
  const buf = await file.arrayBuffer();
  if (buf.byteLength === 0) {
    return uploadApkPage(env, { type: "error", msg: "File APK kosong." });
  }
  if (buf.byteLength > 95 * 1024 * 1024) {
    return uploadApkPage(env, {
      type: "error",
      msg: "APK > 95 MB. Pakai script release-apk.mjs untuk upload langsung ke R2.",
    });
  }
  const apkKey = `apks/yoyong-v${versionCode}.apk`;
  const sha256 = await sha256Hex(buf);
  await env.YOYONG_R2.put(apkKey, buf, {
    httpMetadata: {
      contentType: "application/vnd.android.package-archive",
      contentDisposition: `attachment; filename="Yoyong-Masamba-TV_v${versionCode}.apk"`,
    },
    customMetadata: { versionCode: String(versionCode), versionName, sha256 },
  });
  const info: VersionInfo = {
    versionCode,
    versionName,
    apkKey,
    url: `/api/download?v=${versionCode}`,
    changelog,
    sha256,
    sizeBytes: buf.byteLength,
    releasedAt: new Date().toISOString(),
  };
  await env.YOYONG_KV.put(KV_KEY_VERSION, JSON.stringify(info));
  return uploadApkPage(env, {
    type: "success",
    msg: `APK v${versionName} (versionCode ${versionCode}) berhasil di-release! ${fmtBytes(buf.byteLength)}, sha256 ${sha256.slice(0, 12)}…`,
  });
}
