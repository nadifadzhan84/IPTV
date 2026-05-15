/**
 * Yoyong-Masamba TV update worker.
 *
 * Public endpoints (di-consume aplikasi Android):
 *   GET  /api/version            -> JSON { versionCode, versionName, url, changelog, sha256 }
 *   GET  /api/playlist.m3u       -> playlist M3U terbaru (text/plain)
 *   GET  /api/playlist-version   -> JSON { hash, updatedAt } untuk polling murah
 *   GET  /api/download[?v=N]     -> stream APK dari R2 (atau redirect 302)
 *   GET  /healthz                -> "ok" untuk uptime check
 *
 * Admin API (Bearer <ADMIN_TOKEN> ATAU session cookie dari dashboard):
 *   POST /api/admin/playlist     body=text/plain (isi M3U) -> simpan ke KV
 *   POST /api/admin/release      body=APK binary, header X-Version-Code, X-Version-Name, X-Changelog
 *                                 -> upload ke R2, update version.json di KV
 *   GET  /api/admin/list         -> daftar object APK di R2 + metadata versi
 *
 * Admin dashboard (browser UI, lihat src/admin.ts):
 *   GET  /admin                  -> dashboard (butuh login)
 *   GET  /admin/login            -> form login
 *   POST /admin/login            -> verify password -> set cookie
 *   POST /admin/upload-playlist  -> form multipart upload
 *   POST /admin/upload-apk       -> form multipart upload
 *   POST /admin/logout           -> clear cookie
 */

import { handleAdmin } from "./admin";
import { isAdminAuthenticated } from "./auth";

export interface Env {
  YOYONG_KV: KVNamespace;
  YOYONG_R2: R2Bucket;
  ADMIN_TOKEN: string;
  DEFAULT_VERSION_CODE: string;
  DEFAULT_VERSION_NAME: string;
  DEFAULT_APK_KEY: string;
  PLAYLIST_CACHE_TTL: string;
}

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

const KV_KEY_PLAYLIST = "playlist:m3u";
const KV_KEY_PLAYLIST_META = "playlist:meta";
const KV_KEY_VERSION = "version:current";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    try {
      // Public read endpoints
      if (method === "GET" && path === "/healthz") return text("ok");
      if (method === "GET" && path === "/api/version") return handleGetVersion(env);
      if (method === "GET" && path === "/api/playlist.m3u") return handleGetPlaylist(env);
      if (method === "GET" && path === "/api/playlist-version") return handleGetPlaylistVersion(env);
      if (method === "GET" && path === "/api/download") return handleDownload(request, env, url);

      // Admin dashboard (HTML, cookie auth)
      if (path === "/admin" || path.startsWith("/admin/")) {
        return handleAdmin(request, env, path);
      }

      // Admin API (Bearer atau cookie)
      if (path.startsWith("/api/admin/")) {
        const authed = await isAdminAuthenticated(request, env.ADMIN_TOKEN);
        if (!authed) {
          return json({ error: "unauthorized" }, 401, {
            "www-authenticate": 'Bearer realm="yoyong-admin"',
          });
        }

        if (method === "POST" && path === "/api/admin/playlist") {
          return handleAdminUpdatePlaylist(request, env, ctx);
        }
        if (method === "POST" && path === "/api/admin/release") {
          return handleAdminRelease(request, env);
        }
        if (method === "GET" && path === "/api/admin/list") {
          return handleAdminList(env);
        }
      }

      if (method === "GET" && path === "/") {
        return new Response(null, { status: 302, headers: { location: "/admin" } });
      }

      return json({ error: "not_found", path }, 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("worker error", message);
      return json({ error: "internal_error", message }, 500);
    }
  },
};

// ---------- helpers ----------

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      ...extraHeaders,
    },
  });
}

function text(body: string, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "access-control-allow-origin": "*",
      ...extraHeaders,
    },
  });
}

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function readVersion(env: Env): Promise<VersionInfo> {
  const stored = await env.YOYONG_KV.get<VersionInfo>(KV_KEY_VERSION, "json");
  if (stored) return stored;
  // Fallback ke nilai default dari vars (sebelum admin pernah release).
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

// ---------- public handlers ----------

async function handleGetVersion(env: Env): Promise<Response> {
  const v = await readVersion(env);
  return json(v, 200, {
    "cache-control": "public, max-age=30",
  });
}

async function handleGetPlaylist(env: Env): Promise<Response> {
  const playlist = await env.YOYONG_KV.get(KV_KEY_PLAYLIST);
  if (!playlist) {
    return text("#EXTM3U\n# playlist belum di-seed. POST /api/admin/playlist untuk mengisi.\n", 200, {
      "cache-control": "no-store",
    });
  }
  const meta = await env.YOYONG_KV.get<{ hash: string; updatedAt: string }>(
    KV_KEY_PLAYLIST_META,
    "json"
  );
  const ttl = Number(env.PLAYLIST_CACHE_TTL || "60");
  return new Response(playlist, {
    status: 200,
    headers: {
      "content-type": "audio/x-mpegurl; charset=utf-8",
      "cache-control": `public, max-age=${ttl}`,
      "access-control-allow-origin": "*",
      ...(meta?.hash ? { etag: `"${meta.hash}"` } : {}),
      ...(meta?.updatedAt ? { "last-modified": new Date(meta.updatedAt).toUTCString() } : {}),
    },
  });
}

async function handleGetPlaylistVersion(env: Env): Promise<Response> {
  const meta = await env.YOYONG_KV.get<{ hash: string; updatedAt: string }>(
    KV_KEY_PLAYLIST_META,
    "json"
  );
  if (!meta) return json({ hash: null, updatedAt: null }, 200, { "cache-control": "no-store" });
  return json(meta, 200, { "cache-control": "public, max-age=30" });
}

async function handleDownload(request: Request, env: Env, url: URL): Promise<Response> {
  const versionParam = url.searchParams.get("v");
  let apkKey: string;
  let filename: string;

  if (versionParam) {
    // Versi spesifik (admin upload menyimpan apks/yoyong-v<N>.apk)
    apkKey = `apks/yoyong-v${versionParam}.apk`;
    filename = `Yoyong-Masamba-TV_v${versionParam}.apk`;
  } else {
    const current = await readVersion(env);
    apkKey = current.apkKey;
    filename = `Yoyong-Masamba-TV_v${current.versionCode}.apk`;
  }

  const rangeHeader = request.headers.get("range");
  const range = rangeHeader ? parseRange(rangeHeader) : undefined;
  const obj = await env.YOYONG_R2.get(apkKey, range ? { range } : undefined);
  if (!obj) return json({ error: "apk_not_found", key: apkKey }, 404);

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("content-type", "application/vnd.android.package-archive");
  headers.set("content-disposition", `attachment; filename="${filename}"`);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "public, max-age=300");
  headers.set("access-control-allow-origin", "*");
  if (obj.httpEtag) headers.set("etag", obj.httpEtag);

  if (range && "offset" in range) {
    const totalSize = obj.size;
    const start = range.offset ?? 0;
    const length = range.length ?? totalSize - start;
    const end = start + length - 1;
    headers.set("content-range", `bytes ${start}-${end}/${totalSize}`);
    headers.set("content-length", String(length));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(obj.body, { status: 200, headers });
}

function parseRange(rangeHeader: string): R2Range | undefined {
  // "bytes=0-1023" -> { offset: 0, length: 1024 }
  const m = /^bytes=(\d+)-(\d+)?$/.exec(rangeHeader.trim());
  if (!m) return undefined;
  const start = Number(m[1]);
  if (!m[2]) return { offset: start };
  const end = Number(m[2]);
  return { offset: start, length: end - start + 1 };
}

// ---------- admin handlers ----------

async function handleAdminUpdatePlaylist(
  request: Request,
  env: Env,
  _ctx: ExecutionContext
): Promise<Response> {
  const body = await request.arrayBuffer();
  if (body.byteLength === 0) return json({ error: "empty_body" }, 400);
  if (body.byteLength > 20 * 1024 * 1024) {
    return json({ error: "playlist_too_large", maxBytes: 20 * 1024 * 1024 }, 413);
  }
  const playlistText = new TextDecoder().decode(body);
  if (!playlistText.trimStart().startsWith("#EXTM3U")) {
    return json({ error: "invalid_m3u", hint: "harus diawali dengan #EXTM3U" }, 400);
  }
  const hash = (await sha256Hex(body)).slice(0, 16);
  const updatedAt = new Date().toISOString();
  await Promise.all([
    env.YOYONG_KV.put(KV_KEY_PLAYLIST, playlistText),
    env.YOYONG_KV.put(KV_KEY_PLAYLIST_META, JSON.stringify({ hash, updatedAt })),
  ]);
  return json({ ok: true, hash, updatedAt, sizeBytes: body.byteLength });
}

async function handleAdminRelease(request: Request, env: Env): Promise<Response> {
  const versionCodeRaw = request.headers.get("x-version-code");
  const versionName = request.headers.get("x-version-name") ?? "";
  const changelog = request.headers.get("x-changelog") ?? "";
  if (!versionCodeRaw) return json({ error: "missing_x_version_code" }, 400);
  const versionCode = Number(versionCodeRaw);
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    return json({ error: "invalid_version_code" }, 400);
  }
  if (!versionName) return json({ error: "missing_x_version_name" }, 400);

  const body = await request.arrayBuffer();
  if (body.byteLength === 0) return json({ error: "empty_apk" }, 400);
  if (body.byteLength > 95 * 1024 * 1024) {
    // Worker request body limit pada paid plan ~100 MB. Untuk APK >95 MB
    // gunakan presigned upload langsung ke R2 (lihat script release-apk.mjs).
    return json(
      { error: "apk_too_large_for_worker", hint: "Upload langsung ke R2 via wrangler r2 object put" },
      413
    );
  }

  const apkKey = `apks/yoyong-v${versionCode}.apk`;
  const sha256 = await sha256Hex(body);
  await env.YOYONG_R2.put(apkKey, body, {
    httpMetadata: {
      contentType: "application/vnd.android.package-archive",
      contentDisposition: `attachment; filename="Yoyong-Masamba-TV_v${versionCode}.apk"`,
    },
    customMetadata: {
      versionCode: String(versionCode),
      versionName,
      sha256,
    },
  });

  const info: VersionInfo = {
    versionCode,
    versionName,
    apkKey,
    url: `/api/download?v=${versionCode}`,
    changelog,
    sha256,
    sizeBytes: body.byteLength,
    releasedAt: new Date().toISOString(),
  };
  await env.YOYONG_KV.put(KV_KEY_VERSION, JSON.stringify(info));
  return json({ ok: true, version: info });
}

async function handleAdminList(env: Env): Promise<Response> {
  const [versionInfo, listed] = await Promise.all([
    readVersion(env),
    env.YOYONG_R2.list({ prefix: "apks/" }),
  ]);
  return json({
    current: versionInfo,
    objects: listed.objects.map((o) => ({
      key: o.key,
      size: o.size,
      uploaded: o.uploaded,
      versionCode: o.customMetadata?.versionCode,
      versionName: o.customMetadata?.versionName,
      sha256: o.customMetadata?.sha256,
    })),
  });
}
