# Yoyong-Masamba TV — Update Worker

Cloudflare Worker untuk distribusi **playlist M3U** dan **update APK** aplikasi Android `Yoyong-Masamba TV`.

- **Playlist M3U** disimpan di **Cloudflare KV** (cepat, edge-cached, di-update kapan saja tanpa user perlu install ulang).
- **APK** disimpan di **Cloudflare R2** (object storage, gratis egress, scalable kalau ukuran APK tumbuh).
- **Dashboard admin web** di `/admin` (login pakai ADMIN_TOKEN, drag-drop file di browser).
- **API admin** di `/api/admin/*` (Bearer token, untuk script CI / curl).

```
       Android App                          Cloudflare
┌──────────────────────┐         ┌──────────────────────────────┐
│ GET /api/version     │ ───────▶│  Worker (update.yourdomain)  │
│ GET /api/playlist.m3u│         │      ┌─────────┐             │
│ GET /api/download    │ ◀─────  │      │   KV    │  m3u + ver  │
└──────────────────────┘   302   │      │   R2    │  apk file   │
                                  └────────────────────────────┘
```

---

## Endpoint contract

### Public (di-consume aplikasi Android)

| Method | Path | Response | Catatan |
|---|---|---|---|
| GET | `/api/version` | JSON `{ versionCode, versionName, url, changelog, sha256, sizeBytes, releasedAt }` | Aplikasi panggil ini saat startup |
| GET | `/api/playlist.m3u` | `text/plain` (audio/x-mpegurl) | ETag-aware, edge-cache 60s default |
| GET | `/api/playlist-version` | JSON `{ hash, updatedAt }` | Polling ringan: kalau hash berubah → re-fetch playlist |
| GET | `/api/download?v=N` | APK binary stream (atau versi default kalau `v` tidak ada) | Mendukung Range request untuk resume download |
| GET | `/healthz` | `ok` | Untuk uptime check |

### Admin dashboard (UI di browser, login pakai ADMIN_TOKEN)

| Method | Path | Aksi |
|---|---|---|
| GET | `/admin` | Dashboard (butuh session cookie, kalau belum login → redirect ke `/admin/login`) |
| GET | `/admin/login` | Form login |
| POST | `/admin/login` | Verify password (= ADMIN_TOKEN) → set cookie HTTP-only signed (HMAC-SHA256, expired 12 jam) |
| POST | `/admin/upload-playlist` | Multipart form: pilih file `.m3u`, klik Upload |
| POST | `/admin/upload-apk` | Multipart form: pilih APK + isi versionCode, versionName, changelog |
| POST | `/admin/logout` | Hapus cookie + redirect ke login |

### Admin API (header `Authorization: Bearer <ADMIN_TOKEN>` atau cookie dari dashboard)

| Method | Path | Body | Aksi |
|---|---|---|---|
| POST | `/api/admin/playlist` | text/plain isi M3U | Validasi `#EXTM3U`, simpan ke KV + update hash |
| POST | `/api/admin/release` | APK binary; headers `X-Version-Code`, `X-Version-Name`, `X-Changelog` | Upload ke R2 (`apks/yoyong-v<N>.apk`) + tulis `version:current` di KV |
| GET | `/api/admin/list` | — | Snapshot versi aktif + daftar object APK di R2 |

---

## Setup pertama kali

```bash
cd yoyong-update-worker
npm install

# 1) login Cloudflare (sekali per mesin)
npx wrangler login

# 2) bikin KV namespace (production + preview)
npx wrangler kv namespace create YOYONG_KV
npx wrangler kv namespace create YOYONG_KV --preview
# → tempel id + preview_id ke wrangler.toml

# 3) bikin R2 bucket
npx wrangler r2 bucket create yoyong-apks

# 4) set admin token (jangan tulis di file!)
openssl rand -hex 32           # generate token random
npx wrangler secret put ADMIN_TOKEN
# (paste token di atas saat di-prompt)

# 5) deploy
npm run deploy
# → output: https://yoyong-update-worker.<account>.workers.dev
```

---

## Flow update untuk user (pertanyaan #1 yang sering ditanya)

### Update playlist M3U → instan, tanpa user lakukan apa-apa

1. Kamu update playlist:
   ```bash
   WORKER_URL=https://yoyong-update-worker.<acct>.workers.dev \
   ADMIN_TOKEN=xxx \
   npm run update:playlist -- ./examples/playlist.m3u
   ```
2. KV propagasi ke seluruh edge CF dalam **< 60 detik**.
3. Aplikasi Android fetch `GET /api/playlist.m3u` saat dibuka / di-refresh / polling 5 menit → langsung dapat versi terbaru.

### Update APK → user lihat dialog "Versi baru tersedia"

1. Kamu rilis APK baru:
   ```bash
   WORKER_URL=https://yoyong-update-worker.<acct>.workers.dev \
   ADMIN_TOKEN=xxx \
   npm run release:apk -- \
     --file ./build/Yoyong-Masamba-TV_v5.apk \
     --version 5 \
     --versionName "5.0.0" \
     --changelog "Tambah channel + fix buffering"
   ```
2. Aplikasi user, saat dibuka:
   - fetch `GET /api/version`
   - bandingkan `versionCode` server vs `BuildConfig.VERSION_CODE`
   - kalau lebih baru → tampilkan dialog → user klik **Update**
   - app download via `DownloadManager` dari `GET /api/download`
   - selesai → buka `PackageInstaller` → Android tampilkan dialog install → user klik **Install**

> Silent / background install tanpa dialog Android **tidak mungkin** untuk app pihak ketiga (Play Protect requirement). Selalu butuh konfirmasi user 1x.

---

## Snippet Android (Kotlin)

`AndroidManifest.xml`:
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

<application ...>
    <provider
        android:name="androidx.core.content.FileProvider"
        android:authorities="${applicationId}.fileprovider"
        android:exported="false"
        android:grantUriPermissions="true">
        <meta-data
            android:name="android.support.FILE_PROVIDER_PATHS"
            android:resource="@xml/file_paths" />
    </provider>
</application>
```

`res/xml/file_paths.xml`:
```xml
<paths>
    <external-files-path name="downloads" path="apk/" />
</paths>
```

`UpdateChecker.kt`:
```kotlin
class UpdateChecker(private val context: Context) {
    companion object {
        const val WORKER_URL = "https://yoyong-update-worker.example.workers.dev"
    }

    @Serializable
    data class VersionInfo(
        val versionCode: Int,
        val versionName: String,
        val url: String,
        val changelog: String,
        val sha256: String? = null,
        val sizeBytes: Long? = null
    )

    suspend fun checkAndPromptUpdate(activity: Activity) = withContext(Dispatchers.IO) {
        val client = OkHttpClient()
        val resp = client.newCall(
            Request.Builder().url("$WORKER_URL/api/version").build()
        ).execute()
        if (!resp.isSuccessful) return@withContext
        val info = Json.decodeFromString<VersionInfo>(resp.body!!.string())
        val current = BuildConfig.VERSION_CODE
        if (info.versionCode > current) withContext(Dispatchers.Main) {
            AlertDialog.Builder(activity)
                .setTitle("Versi baru tersedia: ${info.versionName}")
                .setMessage(info.changelog.ifBlank { "Update untuk dapat fitur & perbaikan terbaru." })
                .setPositiveButton("Update") { _, _ ->
                    downloadAndInstall(activity, "$WORKER_URL${info.url}", info.versionName)
                }
                .setNegativeButton("Nanti", null)
                .show()
        }
    }

    private fun downloadAndInstall(activity: Activity, url: String, versionName: String) {
        val filename = "Yoyong-Masamba-TV_v$versionName.apk"
        val outDir = File(activity.getExternalFilesDir(null), "apk").apply { mkdirs() }
        val outFile = File(outDir, filename)

        val req = DownloadManager.Request(Uri.parse(url))
            .setTitle("Mengunduh update Yoyong-Masamba TV")
            .setDestinationUri(Uri.fromFile(outFile))
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setMimeType("application/vnd.android.package-archive")

        val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val downloadId = dm.enqueue(req)

        activity.registerReceiver(object : BroadcastReceiver() {
            override fun onReceive(ctx: Context, intent: Intent) {
                if (intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) == downloadId) {
                    activity.unregisterReceiver(this)
                    installApk(activity, outFile)
                }
            }
        }, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), Context.RECEIVER_NOT_EXPORTED)
    }

    private fun installApk(activity: Activity, apk: File) {
        val uri = FileProvider.getUriForFile(
            activity, "${activity.packageName}.fileprovider", apk
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        activity.startActivity(intent)
    }
}
```

Panggil di `MainActivity.onCreate`:
```kotlin
lifecycleScope.launch { UpdateChecker(this@MainActivity).checkAndPromptUpdate(this@MainActivity) }
```

Untuk **fetch playlist** (tinggal HTTP GET):
```kotlin
val resp = client.newCall(Request.Builder().url("$WORKER_URL/api/playlist.m3u").build()).execute()
val m3u = resp.body!!.string()
// parse pakai library M3U pilihanmu (mis. lib-m3u, atau parse manual #EXTINF)
```

Polling ringan (cek perubahan playlist tanpa download ulang):
```kotlin
val versionResp = client.newCall(Request.Builder().url("$WORKER_URL/api/playlist-version").build()).execute()
val meta: PlaylistMeta = Json.decodeFromString(versionResp.body!!.string())
if (meta.hash != lastSavedHash) refetchPlaylist()
```

---

## Development local

```bash
cp .dev.vars.example .dev.vars      # set ADMIN_TOKEN untuk local
npm run dev                         # wrangler dev → http://localhost:8787

# test cepat:
curl http://localhost:8787/api/version
curl http://localhost:8787/api/playlist.m3u
curl -X POST http://localhost:8787/api/admin/playlist \
  -H "Authorization: Bearer local-dev-token-ganti-ini" \
  -H "Content-Type: audio/x-mpegurl" \
  --data-binary @examples/playlist.m3u
```

`wrangler dev` di-default pakai KV/R2 **lokal** (preview). Untuk uji ke KV/R2 real:
```bash
npm run dev -- --remote
```

---

## Catatan ukuran & cost

| Resource | Limit free tier | Catatan |
|---|---|---|
| KV | 100k reads/hari, 1k writes/hari, value max 25 MB | M3U mungil → muat dengan headroom besar |
| R2 | 10 GB storage, 1M Class A ops/bulan, **0 egress fee** | APK 6 MB → bisa simpan ribuan versi |
| Workers | 100k req/hari (free), 10ms CPU per req | Endpoint ini ringan, tidak akan kena CPU limit |

Untuk APK > 95 MB (jarang), script `release-apk.mjs` otomatis switch pakai `wrangler r2 object put` langsung, lalu tulis metadata ke KV.

---

## Upgrade auth (opsional)

Bearer token oke untuk awal. Kalau mau upgrade:

- **Cloudflare Access** untuk admin endpoint → tambahkan policy di `dash.cloudflare.com → Zero Trust → Access → Applications`, lalu Worker bisa hapus `requireAdmin` (Access yang authentikasi dulu di edge).
- **Rotating token** → bikin endpoint `/api/admin/rotate-token` yang generate token baru & invalidate yang lama.
- **IP allowlist** → cek `request.headers.get("cf-connecting-ip")` di `requireAdmin`.

---

## File-file penting

- `src/index.ts` — Worker code (router + handler)
- `wrangler.toml` — config binding KV/R2
- `examples/playlist.m3u` — contoh playlist untuk seed pertama
- `examples/version.json` — contoh isi `version:current` di KV
- `scripts/release-apk.mjs` — rilis APK baru
- `scripts/update-playlist.mjs` — update playlist M3U
