# Requirements Document

## Introduction

Fitur **Yoyong Full Extension Integration** menggabungkan dua kebutuhan menjadi satu paket terintegrasi pada APK Android **Yoyong-Masamba-TV** (modul `app` di project `IPTVAndroidPlayer`, package `com.iptv.androidplayer`).

Tujuan fitur:

1. **Menghilangkan total seluruh gating lisensi / Donor Tier / Subscription** dari ekstensi Chrome "VideoPlayer MPD/M3U8/IPTV/EPG" yang dibundel sebagai aset WebView. Pada APK v5 layar promosi langganan masih muncul (halaman *Subscribe to VideoPlayer Donor Tier*, paywall PayPal/Kartu/Google Play, tombol *Recover Subscription*, banner footer donor) yang berarti bypass yang ada belum menyeluruh. Setelah fitur ini diterapkan, seluruh fitur "Donor Tier" harus aktif otomatis tanpa pernah memunculkan layar promosi/pembayaran.
2. **Mengintegrasikan seluruh fitur ekstensi VideoPlayer** ke dalam APK Android, mencakup halaman extension (welcome, options, settings, player, clearkey, changelog), engine pemutar (Shaka, HLS.js, HTML5, JWPlayer), dukungan format MPD/M3U8/M3U/EPG, ClearKey manager, Local Play, Edit M3U, Play M3U, multi-bahasa, serta daftar IPTV Indonesia bawaan, dengan link eksternal extension (GitHub, Telegram, Discord, Crowdin, Wiki) tetap dapat dibuka.

Ruang lingkup fitur ini terbatas pada **platform Android**. Companion app iOS/tvOS pada folder `Apple/YoyongMasambaTV` di luar scope.

Bypass dilakukan pada layer aset JavaScript yang dipatch saat proses bundling/packaging (build-time), bukan pada runtime perangkat user. Patch tetap diberlakukan setiap kali asset extension upstream disinkron ulang.

## Glossary

- **Yoyong_App**: Aplikasi Android `Yoyong-Masamba-TV` (`com.iptv.androidplayer`) yang dibangun dari project `IPTVAndroidPlayer`.
- **WebView_Shell**: `MainActivity` berbasis Android `WebView` yang memuat halaman ekstensi melalui origin `https://appassets.androidplatform.net/` (lihat `MainActivity.java`).
- **Extension_Bundle**: Salinan aset Chrome extension "VideoPlayer MPD/M3U8/IPTV/EPG" yang berada di `app/src/main/assets/` (sub-direktori `pages/`, `js/`, `js/translations/`, `iptv/`, `android/`).
- **Upstream_Extension**: Sumber asli ekstensi VideoPlayer di `D:\DATAKU\MY DRIVE\IPTV EXTENSION CHROME` (di luar workspace agent) yang menjadi sumber kebenaran untuk sinkronisasi `Extension_Bundle`.
- **Sync_Pipeline**: Proses build/skrip yang mengekstrak `Upstream_Extension`, menyalinnya ke `Extension_Bundle`, lalu menerapkan `Bypass_Patch` sebelum pengemasan APK.
- **Bypass_Patch**: Sekumpulan transformasi build-time pada `Extension_Bundle` yang menghapus / men-stub modul lisensi, mengaktifkan `Donor_Tier` secara permanen, dan menutup `Subscribe_Page` serta `Paywall_Page`.
- **Donor_Tier**: Tier berbayar pada ekstensi VideoPlayer (donor license key) yang membuka fitur tambahan ("extra features"). Pada Yoyong_App, status Donor_Tier harus selalu aktif.
- **Entitlement_State**: Nilai boolean yang dikembalikan ke seluruh kode ekstensi yang menanyakan status lisensi/donor (mis. flag `licensed`, `donor`, `lk`, `is()` pada modul lisensi).
- **License_Server**: Endpoint HTTP `https://sharkiller.dev/videoplayer/api/` (dan turunannya) yang dipakai modul lisensi ekstensi untuk validasi/issue/recover key.
- **Billing_Endpoint**: URL pihak ketiga terkait pembayaran yang dirujuk halaman langganan (PayPal, MercadoPago, Google Play Billing) termasuk `https://sharkiller.dev/videoplayer/subscribe/`.
- **Subscribe_Page**: Halaman/section dengan judul "Subscribe to VideoPlayer Donor Tier — Unlock all extension features" beserta opsi pembayaran PayPal/Kartu Debit-Kredit/Subscribe (Google Play) dan tombol "Recover Subscription".
- **Paywall_Page**: Halaman pembayaran lain yang muncul setelah Subscribe_Page (PayPal redirect, MercadoPago, "Volver a la tienda", form recover key).
- **Promo_Element**: Setiap elemen UI yang mempromosikan/mereferensikan donor purchase (banner, tombol "Donate", "Get donor key", footer "VideoPlayer Extension for Chrome.", icon GitHub/Telegram/Discord/Crowdin/Wiki yang bertaut ke promo donor, tooltip "donor only").
- **External_Link**: Tautan ke sumber daya komunitas non-billing: GitHub repo, Telegram channel, Discord server, Crowdin (translation), Wiki/Changelog publik.
- **Player_Page**: Halaman utama pemutar video di `assets/iptv/player.html` (URL awal `WebView_Shell`).
- **Extension_Page**: Halaman ekstensi di `assets/pages/`: `welcome.html`, `options.html`, `settings.html`, `player.html`, `clearkey.html`, `changelog.html`.
- **Player_Engine**: Mesin pemutar media di sisi WebView. Engine yang didukung: `Shaka_Engine` (`provider.shaka.js`), `HLS_Engine` (`provider.hlsjs.js`), `HTML5_Engine` (`provider.html5.js`), `JW_Engine` (`jwplayer.*.js`).
- **MPD**: Manifest DASH (Media Presentation Description), MIME `application/dash+xml`.
- **HLS_Manifest**: Manifest HLS dengan ekstensi `.m3u8`, MIME `application/vnd.apple.mpegurl`.
- **M3U_Playlist**: Daftar IPTV format M3U/Extended-M3U dengan ekstensi `.m3u` (mis. `assets/IPTV INDONESIA.m3u`).
- **EPG_Document**: Electronic Program Guide format XMLTV (mis. `assets/android/epg-indonesia.xml`).
- **ClearKey**: Skema DRM ClearKey W3C EME (kunci AES dalam plaintext, format `keyId:key`).
- **Widevine**: Skema DRM Widevine. Pada Yoyong_App, Widevine diizinkan tetapi tidak wajib (best-effort, bergantung pada dukungan perangkat).
- **ClearKey_Manager**: UI dan storage di `assets/pages/clearkey.html`/`clearkey.min.js` untuk mengelola pasangan kunci ClearKey/Widevine.
- **Local_Play**: Fitur memutar berkas media lokal yang dipilih user dari penyimpanan perangkat.
- **Edit_M3U**: Fitur menyunting `M3U_Playlist` di dalam aplikasi (tambah/ubah/hapus channel).
- **Play_M3U**: Fitur memutar channel dari `M3U_Playlist` yang aktif.
- **Translation_Pack**: Berkas lokalisasi `assets/js/translations/<locale>.json` (24 bahasa termasuk `id.json`).
- **Default_Playlist**: Berkas `assets/IPTV INDONESIA.m3u` yang dimuat otomatis saat app pertama kali dibuka.
- **Asset_Origin**: Origin internal `https://appassets.androidplatform.net/` yang dilayani oleh `serveAsset` di `MainActivity.java`.
- **Network_Proxy**: Mekanisme `proxyNetwork` di `MainActivity.java` yang meneruskan request HTTP/HTTPS dari WebView ke jaringan.
- **License_Request**: Request HTTP keluar yang URL-nya mengandung host/path `License_Server` atau `Billing_Endpoint`, atau yang body/method-nya cocok dengan kontrak modul lisensi ekstensi.
- **Stub_Response**: Respons HTTP 200 sintetis yang dibalas `Network_Proxy` (atau interceptor JS) sebagai pengganti `License_Request` agar modul lisensi menganggap aktivasi sukses.
- **Heartbeat**: Polling periodik dari ekstensi ke `License_Server` untuk memvalidasi ulang lisensi.
- **Round_Trip_Property**: Properti PBT yang menyatakan `parse(print(x)) ≡ x` (untuk parser/serializer).
- **Adult_Channel_Regex**: Regex case-insensitive `/adult|dewasa|xxx|18\+|porn|bokep|semi|erotic/` untuk mendeteksi channel dewasa.
- **Parental_Pin**: PIN 4–8 digit yang di-hash SHA-256 untuk membuka kunci channel adult atau membuka aplikasi.
- **R2_Bucket**: Bucket Cloudflare R2 `yoyong-apks` yang menyimpan APK rilis dan playlist default versioned.
- **Update_Manifest**: Berkas JSON publik yang dilayani dari Cloudflare R2 atau Cloudflare Worker, berisi metadata versi APK dan playlist terkini.

## Requirements

### Requirement 1: Bypass Status Entitlement Donor Tier

**User Story:** Sebagai pengguna Yoyong_App, saya ingin seluruh fitur Donor_Tier terbuka secara otomatis, sehingga saya dapat memakai semua kemampuan ekstensi tanpa harus berlangganan.

#### Acceptance Criteria

1. THE Bypass_Patch SHALL menetapkan Entitlement_State bernilai `licensed = true` dan `donor = true` untuk seluruh kode `Extension_Bundle` yang membaca status lisensi.
2. WHEN modul lisensi `Extension_Bundle` memanggil method pengecek aktivasi (mis. `is()` pada kelas pengelola lisensi di `options.min.js`, `settings.min.js`, `iptv/player.min.js`), THE Bypass_Patch SHALL membuat method tersebut mengembalikan nilai yang menandakan lisensi aktif tanpa melakukan permintaan jaringan.
3. THE Bypass_Patch SHALL mengganti default storage `chrome.storage.local` (`chrome-shim.js`) dengan `lk = true`, `ld = true`, dan `lds = true` setiap kali storage dibaca pertama kali.
4. WHERE `Extension_Bundle` membaca daftar fitur yang dibatasi Donor_Tier, THE Bypass_Patch SHALL membuat daftar fitur yang dibatasi tersebut kosong sehingga setiap pengecekan "fitur ini hanya untuk donor" lulus tanpa kondisi.
5. IF kode `Extension_Bundle` mendeteksi inkonsistensi state lisensi (mis. signature mismatch, expired, invalid key), THEN THE Bypass_Patch SHALL menetapkan hasil pengecekan menjadi valid/aktif tanpa memunculkan dialog atau redirect ke Subscribe_Page.
6. WHEN Yoyong_App pertama kali dijalankan dan storage `chrome.storage.local` masih kosong, THE Bypass_Patch SHALL menetapkan default `lk = true`, `ld = true`, dan `lds = true` (saat ini di `assets/android/chrome-shim.js` baris 109–111 nilai default-nya `false`, sehingga modul lisensi melihat status non-donor dan memunculkan Subscribe_Page).

### Requirement 2: Penekanan Halaman Subscribe & Paywall

**User Story:** Sebagai pengguna, saya tidak ingin pernah melihat halaman langganan atau pembayaran apa pun, sehingga pengalaman pakai aplikasi tidak terganggu promosi berbayar.

#### Acceptance Criteria

1. WHEN `WebView_Shell` selesai memuat dokumen apa pun dari Asset_Origin (event `DOMContentLoaded`), THE Bypass_Patch SHALL menghapus seluruh elemen DOM yang judul atau teks node-nya mengandung string "Subscribe to VideoPlayer Donor Tier" (case-insensitive, trimming whitespace) dalam waktu maksimum 100 ms setelah event tersebut dan sebelum elemen menjadi visible di viewport.
2. WHEN `Extension_Bundle` mencoba menavigasi ke Subscribe_Page atau Paywall_Page melalui `location.href`, `location.assign`, `location.replace`, `window.open`, pembuatan iframe, atau form submission yang menargetkan `https://sharkiller.dev/videoplayer/subscribe/` atau path turunannya, THE Bypass_Patch SHALL membatalkan navigasi tersebut, mempertahankan URL aktif dan state DOM halaman sebelumnya tanpa perubahan, serta tidak menampilkan dialog, alert, atau notifikasi visual kepada pengguna.
3. WHEN Extension_Page dimuat ke dalam `WebView_Shell`, THE Bypass_Patch SHALL menghapus dari DOM seluruh elemen interaktif (tombol, anchor, atau input) yang label, `aria-label`, atau teks anaknya cocok persis dengan salah satu dari "PayPal", "Kartu Debit atau Kredit", "Subscribe", atau "Recover Subscription", dalam waktu maksimum 50 ms setelah event `DOMContentLoaded` dan sebelum elemen tersebut menerima focus atau pointer event apa pun.
4. WHEN Extension_Page dimuat untuk locale apa pun yang terdaftar di Translation_Pack, THE Bypass_Patch SHALL menghapus seluruh string yang berbagi kunci translasi yang sama dengan pesan "Recuerda presionar 'Volver a la tienda' después del pago para la correcta creación de la clave de licencia.", untuk setiap locale yang ada di Translation_Pack, sebelum string tersebut dirender ke DOM yang visible.
5. IF kode di `Extension_Bundle` memanggil fungsi yang membangun atau mengembalikan instance Subscribe_Page atau Paywall_Page, THEN THE Bypass_Patch SHALL mencegah halaman tersebut terbentuk dan tidak menambahkannya ke DOM, tanpa memunculkan exception yang menghentikan eksekusi `Extension_Bundle` yang sedang berjalan.
6. IF DOM Asset_Origin menambahkan elemen Subscribe_Page, Paywall_Page, tombol pembayaran, atau pesan promosi yang disebut pada kriteria 1, 3, atau 4 setelah event `DOMContentLoaded` (mis. melalui injeksi asinkron), THEN THE Bypass_Patch SHALL mendeteksi mutasi DOM tersebut dan menghapus elemen yang cocok dalam waktu maksimum 100 ms sejak elemen ditambahkan, hingga `WebView_Shell` menutup halaman.
7. THE Bypass_Patch SHALL menghapus pesan promosi berbahasa Spanyol "Volver a la tienda" dan ekuivalennya dari **seluruh** file `assets/js/translations/<locale>.json` (24 locale: ar, da, de, el, es, fi, fr, he, id, it, ja, ko, nl, no, pt, ro, ru, sl, sv, th, tr, vi, zh-tw, zh), tidak hanya dari `assets/android/messages.js`.
8. WHEN `assets/pages/welcome.html` dirender, THE Bypass_Patch SHALL menghapus seluruh blok `section.version.warning` yang berisi peringatan "Looks like you are using a modified version of this extension... distributed with malware..." beserta link `https://sharkiller.dev/videoplayer/`. Halaman welcome SHALL tidak menampilkan peringatan modifikasi/malware.
9. WHEN `assets/pages/settings.html` dirender, THE Bypass_Patch SHALL menghapus seluruh elemen `div.group.donor-group` (yang memuat input `name="license_data"`, tombol simpan license, dan placeholder `__MSG_settings_donor_license_placeholder__`) sebelum halaman tampil ke pengguna. Tidak boleh ada section "Donor License Key" yang ter-render.
10. WHEN `assets/pages/settings.min.js` mengeksekusi DOM injection ke selector `.msg.license_data` (lihat substring `'<a href="https://sharkiller.dev/videoplayer/subscribe/?utm_source=extension..." class="button paypal" target="_blank">'` di bundle), THE Bypass_Patch SHALL men-stub statement `innerHTML = ...subscribe...paypal...` tersebut menjadi `innerHTML = ""` (atau string kosong yang ekuivalen) saat build, sehingga banner paypal/subscribe tidak pernah disuntik ke DOM saat runtime.

### Requirement 3: Penekanan Promo & Banner Donor

**User Story:** Sebagai pengguna, saya tidak ingin melihat banner, footer, atau elemen UI apa pun yang mempromosikan donasi, sehingga UI tampil bersih.

#### Acceptance Criteria

1. THE Bypass_Patch SHALL menghapus elemen footer "VideoPlayer Extension for Chrome." dari setiap Extension_Page sebelum render selesai.
2. WHERE Extension_Page menampilkan Promo_Element bertaut ke Billing_Endpoint, THE Bypass_Patch SHALL menghapus Promo_Element tersebut dari DOM.
3. WHEN Translation_Pack berisi string yang mempromosikan pembelian donor key (kata kunci `donor`, `subscribe`, `paypal`, `mercadopago`), THE Bypass_Patch SHALL mengganti string tersebut dengan string netral yang tidak mengandung ajakan pembelian.
4. THE Bypass_Patch SHALL menghapus tooltip dan badge berlabel "donor only", "donor key required", atau ekuivalennya pada setiap kontrol UI Extension_Page.
5. WHILE Yoyong_App berjalan, THE Bypass_Patch SHALL memastikan tidak ada notifikasi (`chrome.notifications`, toast, modal) yang berisi ajakan upgrade atau renewal lisensi muncul ke pengguna.
6. WHEN Sync_Pipeline mem-build APK, THE Sync_Pipeline SHALL menghapus berkas asset `assets/pages/img/paypal.png` dan referensi gambar PayPal di seluruh CSS/HTML/JS di `assets/pages/`. Bila berkas tetap diperlukan agar tidak 404, ganti dengan PNG 1x1 transparan.

### Requirement 4: Intercept License & Billing Request

**User Story:** Sebagai pengguna, saya ingin aplikasi tetap berfungsi normal walau perangkat saya online, sehingga modul lisensi tidak gagal dan tidak mengganggu pemutaran.

#### Acceptance Criteria

1. WHEN `Extension_Bundle` mengirim request HTTP ke host `sharkiller.dev` dengan path diawali `/videoplayer/api/`, THE Network_Proxy SHALL membalas dengan Stub_Response berstatus HTTP 200 berisi payload sukses yang valid sesuai kontrak modul lisensi.
2. WHEN `Extension_Bundle` mengirim request HTTP ke Billing_Endpoint (host `sharkiller.dev` path diawali `/videoplayer/subscribe/` atau host `paypal.com`, `paypalobjects.com`, `mercadopago.com`, `play.google.com/billing`), THE Network_Proxy SHALL membalas dengan Stub_Response yang menandakan transaksi sukses tanpa membuka jaringan eksternal.
3. THE Stub_Response SHALL berbentuk JSON yang dapat di-parse oleh modul lisensi ekstensi dan berisi minimal field `status = "ok"`, `licensed = true`, dan `expires_at` dengan nilai tanggal lebih dari 100 tahun ke depan dari waktu request.
4. IF parsing Stub_Response gagal di sisi `Extension_Bundle`, THEN THE Bypass_Patch SHALL menangkap error tersebut dan tetap menetapkan Entitlement_State ke aktif sehingga aplikasi tidak menampilkan dialog error lisensi.
5. WHERE request menggunakan method selain `GET`/`HEAD` (mis. `POST` license check), THE Network_Proxy SHALL tetap membalas dengan Stub_Response berstatus HTTP 200 yang body JSON-nya berisi minimal field `status = "ok"`, tanpa meneruskan request ke jaringan luar.
6. WHEN `Network_Proxy` (di `MainActivity.proxyNetwork`) menerima request dengan method `POST`, `PUT`, `PATCH`, atau `DELETE` ke host License_Server atau Billing_Endpoint, THE Network_Proxy SHALL **tidak** mengembalikan `null` (yang akan menyebabkan request diteruskan ke jaringan luar). Sebagai gantinya, `Network_Proxy` SHALL membalas Stub_Response berstatus HTTP 200 dengan body JSON `{"status":"ok","licensed":true,...}` (saat ini di `MainActivity.java` baris ~258-262 method non-GET/HEAD di-return `null`, lolos ke jaringan).

### Requirement 5: Disable License Heartbeat

**User Story:** Sebagai pengguna, saya tidak ingin aplikasi memboroskan jaringan untuk polling lisensi, sehingga performa tetap optimal.

#### Acceptance Criteria

1. THE Bypass_Patch SHALL menonaktifkan timer `setInterval`/`setTimeout` apa pun yang dijadwalkan oleh modul lisensi `Extension_Bundle` untuk Heartbeat ke License_Server.
2. WHEN `Extension_Bundle` mendaftarkan listener `chrome.alarms` untuk validasi lisensi periodik, THE Bypass_Patch SHALL menjadikan registrasi tersebut no-op.
3. WHILE Yoyong_App berjalan, THE Bypass_Patch SHALL memastikan jumlah License_Request yang sampai ke Network_Proxy bernilai nol setelah inisialisasi awal modul lisensi selesai.
4. IF terjadi event yang biasanya memicu re-validasi lisensi (mis. `visibilitychange`, `online`, `focus`), THEN THE Bypass_Patch SHALL membuat handler re-validasi menjadi no-op; handler diizinkan mengembalikan status aktif, `undefined`, atau melempar error secara internal selama tidak menampilkan Subscribe_Page, Paywall_Page, atau Promo_Element kepada pengguna.

### Requirement 6: Build-Time Patching, Bukan Runtime

**User Story:** Sebagai developer, saya ingin patch lisensi ditanam saat build APK, sehingga pengguna tidak perlu mengaktifkan apa pun dan APK terdistribusi sudah bersih.

#### Acceptance Criteria

1. THE Sync_Pipeline SHALL menerapkan Bypass_Patch sebelum aset disalin ke `app/src/main/assets/` dalam proses build APK.
2. WHEN APK Yoyong_App dipasang di perangkat baru tanpa konektivitas Internet, THE Yoyong_App SHALL menampilkan Player_Page sebagai halaman utama yang dapat digunakan; pencegahan aktif Subscribe_Page, Paywall_Page, dan Promo_Element diatur oleh Requirement 2 dan Requirement 3.
3. THE Bypass_Patch SHALL idempoten: menjalankan Sync_Pipeline dua kali berurutan terhadap `Extension_Bundle` yang sama menghasilkan output byte-equivalent.
4. THE Sync_Pipeline SHALL mencatat (log) daftar file yang dimodifikasi dan jumlah substitusi yang dilakukan, sehingga audit patch dapat diverifikasi.
5. IF `Upstream_Extension` mengubah struktur modul lisensi sehingga pola Bypass_Patch tidak ditemukan, THEN THE Sync_Pipeline SHALL gagal dengan exit code non-nol dan menampilkan pesan kesalahan yang menunjuk file dan pola yang hilang.
6. WHEN Sync_Pipeline mem-build APK, THE Sync_Pipeline SHALL menghapus key promosi dari `assets/android/messages.js` minimal: `settings_donor_license`, `settings_donor_license_title`, `settings_donor_license_donate_desc`, `settings_donor_license_donate_link`, `settings_donor_license_donate_desc_extra`, `settings_donor_license_placeholder`, `settings_paypal_title`, `license_invalid`, `license_request_timeout`, `license_request_failed`, `license_thank_you`, `license_unlock_features`, `license_epg`, `license_channels`. Untuk key yang masih dibutuhkan oleh kode UI agar tidak undefined, ganti nilainya dengan string kosong atau placeholder netral.
7. WHEN Sync_Pipeline mem-build APK, THE Sync_Pipeline SHALL **rebrand** judul `<h1>` di `assets/pages/welcome.html` dari `VideoPlayer MPD/M3U8/IPTV/EPG` menjadi `Yoyong Masamba TV` dan mengganti link Discord upstream `discord.gg/q3eukAQtzp`, Telegram `t.me/videoplayer_iptv`, serta Crowdin `crowdin.com/project/reproductor-mpd` dengan link komunitas Yoyong (whitelist External_Link yang dideklarasikan di `assets/android/brand.js`). IF link komunitas Yoyong belum dikonfigurasi, THEN Sync_Pipeline SHALL menghapus baris `<li>` Discord/Telegram/Crowdin tersebut.

### Requirement 7: Sinkronisasi Asset Extension dari Sumber Upstream

**User Story:** Sebagai developer, saya ingin proses ekstrak ulang dari ekstensi Chrome upstream terdokumentasi, sehingga pembaruan ekstensi mudah disinkronkan ke APK.

#### Acceptance Criteria

1. THE Sync_Pipeline SHALL menerima parameter path Upstream_Extension (mis. `D:\DATAKU\MY DRIVE\IPTV EXTENSION CHROME`) dan path target `Extension_Bundle` di `app/src/main/assets/`.
2. WHEN Sync_Pipeline dijalankan, THE Sync_Pipeline SHALL menyalin halaman Extension_Page (`welcome.html`, `options.html`, `settings.html`, `player.html`, `clearkey.html`, `changelog.html`) beserta CSS/JS minified-nya ke `assets/pages/`.
3. WHEN Sync_Pipeline dijalankan, THE Sync_Pipeline SHALL menyalin engine pemutar (`jwplayer.*.js`, `provider.shaka.js`, `provider.hlsjs.js`, `provider.html5.js`, polyfills) ke `assets/js/`.
4. WHEN Sync_Pipeline dijalankan, THE Sync_Pipeline SHALL menyalin seluruh berkas Translation_Pack ke `assets/js/translations/` dengan nama file dan locale yang sama.
5. WHERE Upstream_Extension menyertakan asset tambahan (font, gambar, ikon, EPG sample), THE Sync_Pipeline SHALL menyalin asset tersebut dengan menjaga struktur direktori relatif.
6. IF berkas pada Upstream_Extension tidak dapat dibaca (akses ditolak / tidak ada), THEN THE Sync_Pipeline SHALL menggagalkan eksekusi dan melaporkan path yang tidak dapat diakses.

### Requirement 8: Akses Halaman Extension dari WebView_Shell

**User Story:** Sebagai pengguna, saya ingin bisa membuka semua halaman ekstensi (welcome, options, settings, player, clearkey, changelog), sehingga semua kemampuan ekstensi tersedia di Android.

#### Acceptance Criteria

1. THE Yoyong_App SHALL menjadikan `https://appassets.androidplatform.net/iptv/player.html` sebagai URL awal saat aplikasi diluncurkan pertama kali.
2. WHEN pengguna menavigasi dari Player_Page ke salah satu Extension_Page (`welcome.html`, `options.html`, `settings.html`, `clearkey.html`, `changelog.html` di `assets/pages/`), THE WebView_Shell SHALL memuat halaman tersebut dari Asset_Origin tanpa error 404.
3. THE WebView_Shell SHALL menyajikan setiap berkas di `assets/pages/`, `assets/js/`, `assets/js/translations/`, `assets/iptv/`, dan `assets/android/` melalui Asset_Origin dengan MIME type yang benar (sesuai tabel di `MainActivity.mimeFor`).
4. WHEN halaman Extension_Page memanggil API `chrome.*` (mis. `chrome.storage.local`, `chrome.i18n.getMessage`, `chrome.runtime.sendMessage`), THE chrome-shim SHALL melayani panggilan tersebut tanpa melempar exception.
5. IF Extension_Page meminta resource yang tidak ada di Extension_Bundle, THEN THE WebView_Shell SHALL membalas HTTP 404 dan TIDAK boleh memicu redirect logis ke Subscribe_Page atau Paywall_Page yang berasal dari kode `Extension_Bundle`; perilaku error default WebView (mis. dialog "Webpage not available") diluar kontrol fitur ini dan diizinkan tampil.
6. WHEN `assets/iptv/player.html` dimuat, THE WebView_Shell SHALL menyajikan asset tambahan yang dirujuk halaman tersebut tanpa 404: `assets/iptv/buffer-tweak.js`, `assets/iptv/quality-check.js`, `assets/iptv/quality-fix.css`, `assets/iptv/channel-logo-fix.js`, `assets/iptv/smart-favorites.js`, `assets/iptv/smart-favorites.css`, `assets/js/subtitle.js`. Berkas-berkas ini termasuk dalam Extension_Bundle yang disinkron oleh Sync_Pipeline.

### Requirement 9: Dukungan Multi-Engine Pemutaran

**User Story:** Sebagai pengguna, saya ingin memutar berbagai format streaming (DASH, HLS, MP4) dengan engine yang sesuai, sehingga channel apa pun dapat tampil.

#### Acceptance Criteria

1. WHEN Player_Page menerima URL berakhiran `.mpd` atau dengan MIME `application/dash+xml`, THE Player_Page SHALL memutar stream tersebut menggunakan Shaka_Engine.
2. WHEN Player_Page menerima URL berakhiran `.m3u8` atau dengan MIME `application/vnd.apple.mpegurl`, THE Player_Page SHALL memutar stream tersebut menggunakan HLS_Engine.
3. WHEN Player_Page menerima URL berakhiran `.mp4`, `.webm`, atau MIME `video/*` non-streaming, THE Player_Page SHALL memutar stream tersebut menggunakan HTML5_Engine.
4. THE Player_Page SHALL meng-host engine via JW_Engine (`jwplayer.js`) sebagai shell pengontrol UI, dengan provider plugin Shaka_Engine, HLS_Engine, dan HTML5_Engine terdaftar.
5. IF semua engine yang terdaftar gagal memutar URL, THEN THE Player_Page SHALL menampilkan pesan error yang dapat dibaca pengguna dan menyediakan opsi membuka stream di player eksternal melalui `AndroidBridge.openExternalPlayer`.
6. WHERE perangkat target memiliki dukungan Widevine, THE Shaka_Engine SHALL diizinkan menerima permintaan DRM Widevine; jika perangkat tidak mendukung atau request DRM gagal, THE Player_Page SHALL TIDAK crash (penanganan pesan kegagalan DRM diserahkan ke perilaku default Player_Engine).

### Requirement 10: ClearKey Manager

**User Story:** Sebagai pengguna IPTV, saya ingin mengelola pasangan ClearKey untuk channel terenkripsi, sehingga channel ClearKey-protected dapat saya tonton.

#### Acceptance Criteria

1. THE Extension_Page `clearkey.html` SHALL dapat dibuka dari Player_Page atau dari menu options.
2. WHEN pengguna menambahkan pasangan `keyId:key` melalui ClearKey_Manager, THE ClearKey_Manager SHALL menyimpan entri tersebut ke `chrome.storage.local` dengan key `customCK_data`.
3. WHEN Player_Page memutar `MPD` atau `HLS_Manifest` yang membutuhkan ClearKey dan ada entri cocok di `customCK_data`, THE Shaka_Engine SHALL menggunakan entri tersebut sebagai DRM clearkey.
4. THE ClearKey_Manager SHALL mengekspor entri sebagai blok `#KODIPROP:inputstream.adaptive.license_type=clearkey` + `#KODIPROP:inputstream.adaptive.license_key=...` saat pengguna meminta export ke M3U_Playlist.
5. IF entri `keyId` atau `key` tidak berformat heksadesimal valid (panjang 32 karakter heks untuk masing-masing), THEN THE ClearKey_Manager SHALL menolak penyimpanan dan menampilkan pesan validasi.

### Requirement 11: Parser & Pretty Printer M3U

**User Story:** Sebagai pengguna IPTV, saya ingin mengimpor dan mengekspor playlist M3U, sehingga daftar channel dapat dipertukarkan.

#### Acceptance Criteria

1. THE M3U_Parser SHALL memparse berkas M3U yang valid (header `#EXTM3U`, baris `#EXTINF:<duration>,<title>`, baris URL, atribut KODIPROP) menjadi struktur internal channel.
2. THE M3U_Pretty_Printer SHALL menyerialisasikan struktur internal channel menjadi teks M3U yang valid dan dapat diparse ulang oleh M3U_Parser.
3. FOR ALL struktur channel `c` yang valid, `M3U_Parser(M3U_Pretty_Printer(c))` SHALL menghasilkan struktur yang ekuivalen dengan `c` (Round_Trip_Property).
4. WHEN berkas M3U mengandung baris yang tidak dikenal, THE M3U_Parser SHALL melewati baris tersebut tanpa menggagalkan parsing keseluruhan.
5. IF berkas M3U tidak mengandung header `#EXTM3U`, THEN THE M3U_Parser SHALL mengembalikan error deskriptif yang menyebutkan baris pertama berkas.

### Requirement 12: Parser EPG (XMLTV)

**User Story:** Sebagai pengguna IPTV, saya ingin melihat jadwal acara channel, sehingga saya tahu program yang sedang berlangsung.

#### Acceptance Criteria

1. THE EPG_Parser SHALL memparse EPG_Document (XMLTV) yang valid, ekstrak elemen `<channel>` dan `<programme>` dengan atribut `start`, `stop`, `channel`, dan child `<title>`, `<desc>`.
2. THE EPG_Pretty_Printer SHALL menyerialisasikan struktur EPG internal menjadi XMLTV yang dapat diparse ulang oleh EPG_Parser.
3. FOR ALL struktur EPG internal `e` yang valid, `EPG_Parser(EPG_Pretty_Printer(e))` SHALL menghasilkan struktur yang ekuivalen dengan `e` (Round_Trip_Property).
4. WHEN Player_Page memuat M3U_Playlist yang merefer EPG via atribut `url-tvg` atau `x-tvg-url`, THE Yoyong_App SHALL men-download dan memparse EPG_Document tersebut, lalu menampilkan program yang sedang berlangsung pada channel terkait.
5. IF EPG_Document menggunakan kompresi `.gz`, THEN THE Yoyong_App SHALL men-dekompresi sebelum parsing.
6. WHERE pengaturan `epgEnabled` di `chrome.storage.local` bernilai `false`, THE Yoyong_App SHALL melewati pemuatan EPG dan tidak menampilkan UI EPG.

### Requirement 13: Local Play (File Lokal)

**User Story:** Sebagai pengguna, saya ingin memutar berkas video lokal dari penyimpanan perangkat, sehingga saya bisa memakai aplikasi tanpa koneksi.

#### Acceptance Criteria

1. THE Player_Page SHALL menyediakan kontrol untuk memilih berkas lokal (input `<input type="file">` atau pemicu via AndroidBridge).
2. WHEN pengguna memilih berkas lokal dengan ekstensi yang didukung Player_Engine (`.mp4`, `.webm`, `.m3u8`, `.mpd`, `.mkv` jika engine mendukung), THE Player_Page SHALL memutar berkas tersebut tanpa upload ke jaringan.
3. IF berkas lokal yang dipilih tidak didukung Player_Engine apa pun, THEN THE Player_Page SHALL menampilkan pesan error tanpa crash.

### Requirement 14: Edit M3U & Play M3U dari Aplikasi

**User Story:** Sebagai pengguna, saya ingin menyunting daftar channel dan langsung memutarnya dari aplikasi, sehingga saya tidak perlu editor eksternal.

#### Acceptance Criteria

1. THE Extension_Page SHALL menyediakan antarmuka untuk menampilkan daftar channel dari M3U_Playlist aktif.
2. WHEN pengguna menambah, mengubah, atau menghapus channel di antarmuka edit, THE Yoyong_App SHALL memperbarui M3U_Playlist aktif yang tersimpan di `chrome.storage.local`.
3. WHEN pengguna mengeklik channel di antarmuka, THE Player_Page SHALL memutar URL channel tersebut menggunakan Player_Engine yang sesuai.
4. WHERE pengguna memuat M3U_Playlist eksternal dari URL, THE Yoyong_App SHALL men-download playlist via Network_Proxy lalu menambahkannya sebagai playlist tambahan.
5. THE Yoyong_App SHALL memuat Default_Playlist (`assets/IPTV INDONESIA.m3u`) sebagai playlist awal saat tidak ada playlist user yang tersimpan; IF Default_Playlist tidak ditemukan atau gagal diparse pada saat pertama kali dijalankan, THEN THE Yoyong_App SHALL gagal diam-diam dengan menampilkan antarmuka playlist kosong (tanpa dialog error).

### Requirement 15: Multi-Bahasa (Lokalisasi)

**User Story:** Sebagai pengguna Indonesia, saya ingin antarmuka tampil dalam Bahasa Indonesia, sehingga saya nyaman memakainya.

#### Acceptance Criteria

1. THE Yoyong_App SHALL memuat Translation_Pack yang sesuai dengan locale perangkat dari `assets/js/translations/<locale>.json`.
2. WHEN locale perangkat tidak ada di Translation_Pack, THE Yoyong_App SHALL fallback ke `en.json` (atau `id.json` jika `en.json` tidak tersedia).
3. THE chrome-shim `chrome.i18n.getMessage` SHALL mengembalikan string Translation_Pack yang sesuai dengan key, dengan substitusi `$N$` placeholder yang benar. IF Translation_Pack belum berhasil dimuat, THEN `chrome.i18n.getMessage` SHALL tetap dapat dipanggil tanpa melempar exception (mis. mengembalikan key sebagai fallback).
4. WHERE Translation_Pack memuat string yang merujuk ke "Donor Tier" / "subscribe", THE Bypass_Patch SHALL menggantinya dengan string netral (mis. mengganti kata `donor` menjadi `Masamba`) sebelum string ditampilkan.

### Requirement 16: External Link untuk Komunitas

**User Story:** Sebagai pengguna, saya ingin tetap bisa membuka tautan komunitas (GitHub, Telegram, Discord, Crowdin, Wiki, Changelog publik), sehingga saya bisa cari bantuan dan kontribusi.

#### Acceptance Criteria

1. WHEN pengguna mengeklik External_Link non-billing pada Extension_Page, THE WebView_Shell SHALL membuka tautan tersebut di browser eksternal melalui `Intent.ACTION_VIEW`. IF intent gagal diluncurkan (mis. browser tidak ada), THEN THE WebView_Shell SHALL gagal diam-diam tanpa menampilkan pesan error kepada pengguna (lihat juga AC 16.4 untuk skenario tidak ada browser sama sekali).
2. THE Bypass_Patch SHALL memastikan External_Link tidak diubah/diblok meskipun seluruh Promo_Element dan Billing_Endpoint ditekan.
3. WHILE pengguna berinteraksi dengan Extension_Page, THE Yoyong_App SHALL membedakan External_Link komunitas (GitHub, Telegram, Discord, Crowdin, Wiki, Changelog publik) dari Billing_Endpoint dengan whitelist host yang dideklarasikan eksplisit di kode.
4. IF tidak ada aplikasi browser yang tersedia di perangkat, THEN THE Yoyong_App SHALL menampilkan pesan toast "Tidak ada browser yang tersedia" dan tidak crash.

### Requirement 17: Default Playlist IPTV Indonesia

**User Story:** Sebagai pengguna Indonesia, saya ingin daftar channel Indonesia siap pakai saat pertama kali membuka aplikasi, sehingga saya tidak perlu mengimpor playlist sendiri.

#### Acceptance Criteria

1. THE Yoyong_App SHALL menyertakan `assets/IPTV INDONESIA.m3u` sebagai Default_Playlist di dalam APK.
2. WHEN aplikasi pertama kali diluncurkan dan tidak ada playlist user di storage, THE Player_Page SHALL memuat Default_Playlist secara otomatis.
3. THE Default_Playlist SHALL valid menurut Requirement 11 (dapat diparse oleh M3U_Parser).
4. WHEN pengguna menyimpan playlist tambahan, THE Default_Playlist SHALL tetap tersedia sebagai opsi yang dapat dipilih kembali dari menu pengaturan.

### Requirement 18: Out-of-Scope Apple

**User Story:** Sebagai project owner, saya ingin scope fitur ini hanya Android, sehingga companion app Apple tidak ikut terpengaruh.

#### Acceptance Criteria

1. THE Sync_Pipeline SHALL TIDAK memodifikasi berkas apa pun di direktori `Apple/` pada repository.
2. WHERE perubahan menyentuh struktur asset bersama, THE Sync_Pipeline SHALL menempatkan output hanya di `IPTVAndroidPlayer/app/src/main/assets/`.

### Requirement 19: Properti Korektnes untuk Property-Based Testing

**User Story:** Sebagai QA engineer, saya ingin properti korektnes yang dapat diuji secara generatif, sehingga regresi pada bypass dan integrasi extension dapat terdeteksi otomatis.

#### Acceptance Criteria

1. **Properti P1 — No Subscribe/Paywall ever:** FOR ALL URL Extension_Page yang ada di Extension_Bundle, dan FOR ALL state `chrome.storage.local` yang valid, halaman yang ter-render SHALL TIDAK mengandung node DOM dengan teks/judul yang cocok dengan pola Subscribe_Page atau Paywall_Page (regex case-insensitive: `subscribe to (videoplayer )?donor`, `recover subscription`, `volver a la tienda`, `videoplayer extension for chrome\\.`).
2. **Properti P2 — Always entitled:** FOR ALL pemanggilan API entitlement (`chrome.storage.local.get(['lk','ld','lds'])`, method `is()` modul lisensi, flag `donor`), hasil yang dikembalikan SHALL menandakan status aktif/unlocked.
3. **Properti P3 — License request stubbing:** FOR ALL request HTTP yang URL-nya cocok pola `License_Request` (host `sharkiller.dev` path `/videoplayer/api/` atau `/videoplayer/subscribe/`), Network_Proxy SHALL menjawab dengan Stub_Response berstatus 200 dan body JSON yang dapat diparse modul lisensi sebagai sukses.
4. **Properti P4 — M3U round-trip:** FOR ALL struktur channel `c` yang valid, `M3U_Parser(M3U_Pretty_Printer(c))` SHALL ekuivalen dengan `c`.
5. **Properti P5 — EPG round-trip:** FOR ALL struktur EPG `e` yang valid, `EPG_Parser(EPG_Pretty_Printer(e))` SHALL ekuivalen dengan `e`.
6. **Properti P6 — Playable streams:** FOR ALL URL stream yang valid dan dapat dijangkau dengan ekstensi `.mpd`, `.m3u8`, atau `.mp4`/`.webm`, Player_Page SHALL memilih engine yang sesuai (Shaka_Engine untuk MPD, HLS_Engine untuk M3U8, HTML5_Engine untuk MP4/WEBM) dan engine SHALL melaporkan event `ready`. WHERE URL stream tidak valid atau tidak dapat dijangkau, engine DIIZINKAN gagal melaporkan `ready` (skenario error path, tidak melanggar properti).
7. **Properti P7 — Idempotent patch:** FOR ALL Extension_Bundle yang sudah dipatch, menjalankan Sync_Pipeline lagi SHALL menghasilkan byte-equivalent output (no double-patching, no drift).
8. **Properti P8 — No promo content:** FOR ALL string Translation_Pack setelah Bypass_Patch, string SHALL TIDAK mengandung kata kunci promosi pembelian (regex case-insensitive: `\\bdonor key\\b`, `\\bsubscribe\\b`, `\\bpaypal\\b`, `\\bmercadopago\\b`) kecuali bila string tersebut adalah label External_Link komunitas yang ada di whitelist.
9. **Properti P9 — Update manifest robustness:** FOR ALL Update_Manifest yang valid (memenuhi schema), parsing SHALL sukses dan menghasilkan model yang konsisten; FOR ALL Update_Manifest invalid, parsing SHALL gagal anggun (return `null`/error tanpa crash).
10. **Properti P10 — PIN hash determinism:** FOR ALL PIN string `p` (4–8 digit), `sha256(p)` SHALL deterministik dan tidak dapat di-reverse ke plaintext.
11. **Properti P11 — Recent channels capacity:** FOR ALL urutan operasi `addRecent(channel)`, ukuran `ym_recent_channels_v2` SHALL ≤ 30.
12. **Properti P12 — Search consistency:** FOR ALL query `q` dan playlist `P`, hasil filter `search(q, P)` SHALL konsisten (idempoten) dan ekuivalen dengan `P.filter(c => c.searchText.includes(q.toLowerCase()))`.
13. **Properti P13 — No upstream branding:** FOR ALL halaman Extension_Page yang ter-render setelah Bypass_Patch, DOM SHALL TIDAK mengandung teks `VideoPlayer MPD/M3U8/IPTV/EPG`, `sharkiller.dev`, `discord.gg/q3eukAQtzp`, `t.me/videoplayer_iptv`, atau `crowdin.com/project/reproductor-mpd`.
14. **Properti P14 — Asset bundle integrity:** FOR ALL berkas script/stylesheet yang dirujuk oleh `assets/iptv/player.html` dan `assets/pages/*.html`, berkas tersebut SHALL ada di `Extension_Bundle` (tidak ada 404).
15. **Properti P15 — Manifest icon resolution:** FOR ALL densitas DPI yang dideklarasikan di `res/mipmap-*/`, ikon `ic_launcher` dan `ic_launcher_round` SHALL ada dengan dimensi yang sesuai standar Android.
16. **Properti P16 — Intent filter handling:** FOR ALL URI dengan ekstensi `.m3u`, `.m3u8`, atau `.mpd` (skema `file`, `content`, `http`, `https`), `MainActivity.resolveActivity` SHALL mengembalikan Yoyong_App sebagai salah satu handler.

Catatan implementasi PBT:
- Properti P1, P2, P3, P8 dieksekusi pada DOM headless (mis. JSDOM/Playwright) dengan generator state storage `chrome.storage.local` acak yang valid; iterasi 100x layak (operasi murni di-memory).
- Properti P4, P5 adalah unit-test PBT klasik (parser/printer murni); iterasi 200x.
- Properti P6 dijalankan sebagai integration test ringan dengan **mock** server yang melayani manifest contoh; iterasi 5–10x cukup karena cost per-iterasi tinggi.
- Properti P7 adalah test idempotent build: jalankan Sync_Pipeline dua kali pada fixture, bandingkan hash; tidak butuh PBT generator (1 eksekusi).
- Untuk akusisi entitlement aktual di runtime perangkat (DRM aktif, license server live), gunakan integration test dengan 1–3 contoh, bukan PBT.

### Requirement 20: Update Notifier via Cloudflare R2

**User Story:** Sebagai pengguna, saya ingin diberi tahu bila ada APK Yoyong baru atau playlist `IPTV INDONESIA.m3u` baru di server, sehingga saya bisa selalu pakai versi terkini.

**Catatan teknis:** Cloudflare R2 bucket `yoyong-apks` (Account ID `6afe84e863d5bd6e0e69d17108dd5441`) sudah ada dan berisi 3 objek (21.08 MB). Endpoint S3 API: `https://6afe84e863d5bd6e0e69d17108dd5441.r2.cloudflarestorage.com`. Worker/public URL terpisah akan disediakan untuk endpoint manifest publik.

#### Acceptance Criteria

1. THE Yoyong_App SHALL membaca Update_Manifest (JSON publik di R2_Bucket atau Cloudflare Worker, path konfigurasi: `update_manifest_url` di `chrome.storage.local`) yang berisi minimal: `apk.latestVersionCode`, `apk.latestVersionName`, `apk.downloadUrl`, `apk.releaseNotes`, `playlist.version`, `playlist.url`, `playlist.checksum`.
2. WHEN Yoyong_App diluncurkan dan jaringan tersedia, THE Yoyong_App SHALL meminta Update_Manifest dengan timeout maksimum 5 detik dan cache hasilnya selama 6 jam (TTL configurable).
3. WHEN `apk.latestVersionCode` di Update_Manifest lebih besar dari `BuildConfig.VERSION_CODE` aplikasi, THE Yoyong_App SHALL menampilkan dialog non-blocking "Versi baru tersedia" dengan tombol "Update Sekarang" (membuka `apk.downloadUrl` via `Intent.ACTION_VIEW`) dan tombol "Nanti".
4. WHEN `playlist.version` atau `playlist.checksum` di Update_Manifest berbeda dari nilai yang tersimpan di `chrome.storage.local` (`ym_default_playlist_version`), THE Yoyong_App SHALL men-download playlist dari `playlist.url`, memvalidasi checksum, lalu menggantikan Default_Playlist yang dipakai aplikasi (cache lokal di internal storage app), dan menyimpan version+checksum baru ke storage.
5. IF Update_Manifest tidak dapat diakses (offline, 404, JSON invalid), THEN THE Yoyong_App SHALL gagal diam-diam (tidak menampilkan error ke user) dan tetap menggunakan APK terinstall + Default_Playlist asset bawaan.
6. THE Yoyong_App SHALL menyediakan tombol "Cek Update" di halaman Settings yang memicu pengecekan ulang Update_Manifest, mengabaikan cache TTL.
7. WHILE dialog "Update tersedia" ditampilkan, IF user menolak ("Nanti"), THEN THE Yoyong_App SHALL tidak menampilkan dialog yang sama lagi sampai `apk.latestVersionCode` berubah atau user memicu "Cek Update" manual.
8. THE Yoyong_App SHALL TIDAK memodifikasi APK terinstall sendiri; pemasangan APK baru dilakukan oleh user melalui Package Installer Android (Intent untuk membuka URL APK).
9. THE Yoyong_App SHALL menggunakan `BuildConfig.WORKER_BASE_URL` (saat ini `https://yoyong-update-worker.yoyongmasamba.workers.dev`) sebagai base URL Cloudflare Worker untuk semua endpoint update (`/manifest.json`, `/playlist`, `/apk-url`). IF user telah menetapkan `update_manifest_url` di `chrome.storage.local`, THEN nilai storage menjadi override yang menggantikan `BuildConfig.WORKER_BASE_URL` selama berlaku, dan dapat di-reset ke default oleh user.

### Requirement 21: PIN Parental & Adult Content Lock

**User Story:** Sebagai orang tua, saya ingin mengunci channel dewasa dengan PIN, sehingga anak-anak tidak bisa membukanya.

#### Acceptance Criteria

1. THE Yoyong_App SHALL menyediakan menu pengaturan PIN dengan validasi Parental_Pin minimal 4 digit dan maksimum 8 digit.
2. WHEN user menyetel Parental_Pin, THE Yoyong_App SHALL menyimpan hash SHA-256 PIN di `localStorage` dengan key `ym_parental_pin_hash` (PIN plaintext TIDAK boleh disimpan).
3. WHEN setting `lockAdult = true` (key `ym_settings_v2.lockAdult`) dan user mengeklik channel yang nama atau group-nya cocok Adult_Channel_Regex, THE Yoyong_App SHALL menampilkan modal PIN sebelum memutar channel.
4. WHERE setting `lockApp = true` (key `ym_settings_v2.lockApp`), THE Yoyong_App SHALL meminta Parental_Pin saat aplikasi pertama kali dibuka di sesi tersebut.
5. WHEN PIN yang dimasukkan user cocok dengan hash tersimpan, THE Yoyong_App SHALL menetapkan `state.parentalUnlocked = true` untuk sesi aktif dan langsung memutar channel.
6. IF user memasukkan PIN salah 5 kali berturut-turut, THEN THE Yoyong_App SHALL menampilkan cooldown 30 detik sebelum input PIN berikutnya diterima.
7. THE Yoyong_App SHALL menampilkan ikon gembok di kartu channel adult selama Parental_Pin belum di-unlock untuk sesi tersebut.

### Requirement 22: Favorit & Recent Channels

**User Story:** Sebagai pengguna, saya ingin menandai channel favorit dan melihat channel yang baru saja saya tonton, sehingga saya bisa cepat kembali ke channel kesukaan.

#### Acceptance Criteria

1. THE Yoyong_App SHALL menyediakan tombol bintang pada setiap channel di dashboard untuk toggle favorit.
2. WHEN user menambahkan channel ke favorit, THE Yoyong_App SHALL menyimpan snapshot channel (`id`, `name`, `url`, `logo`, `group`, `tvgId`, `tvgName`, `headers`, `mime`, `licenseType`, `licenseKey`) ke `localStorage` key `ym_favorites_v2`.
3. WHEN user memutar channel, THE Yoyong_App SHALL menambahkan snapshot channel tersebut ke daftar `ym_recent_channels_v2`, dengan deduplication (channel yang sama dipindah ke posisi paling atas) dan kapasitas maksimum 30 entri.
4. THE Yoyong_App SHALL menampilkan tab "Favorit" dan tab "Terakhir Ditonton" di dashboard yang menampilkan daftar dari kedua storage tersebut.
5. WHEN user menghapus channel dari favorit, THE Yoyong_App SHALL menghapus entri dari `ym_favorites_v2` dan menampilkan toast konfirmasi.
6. WHILE channel sedang aktif dimainkan, THE Yoyong_App SHALL menampilkan indikator favorit pada toolbar (state aktif/non-aktif sesuai `ym_favorites_v2`).

### Requirement 23: External Player Picker

**User Story:** Sebagai pengguna, saya ingin bisa membuka stream di player luar (VLC, MX Player), sehingga channel yang tidak bisa diputar di player internal tetap bisa ditonton.

#### Acceptance Criteria

1. THE AndroidManifest.xml SHALL mendeklarasikan `<queries>` untuk paket `org.videolan.vlc`, `com.mxtech.videoplayer.ad`, dan `com.mxtech.videoplayer.pro` agar `Intent.resolveActivity` bekerja di Android 11+.
2. THE Yoyong_App SHALL menyediakan tombol "External Player" pada setiap channel di dashboard yang membuka picker daftar player yang ter-install.
3. WHEN user memilih player dari picker, THE AndroidBridge SHALL me-launch `Intent.ACTION_VIEW` dengan `setPackage(preferredPackage)`, MIME `video/*`, data URI = stream URL, extra `title` = nama channel.
4. WHEN intent dengan paket spesifik gagal (player tidak ter-install), THE AndroidBridge SHALL fallback ke `Intent.createChooser` tanpa `setPackage` agar Android menampilkan picker sistem.
5. IF tidak ada player luar terpasang sama sekali, THEN THE Yoyong_App SHALL menampilkan toast "Player luar tidak ditemukan" tanpa crash.
6. WHEN channel memiliki `headers` kustom (User-Agent, Referer, Origin), THE AndroidBridge SHALL menerapkan headers tersebut via `setRequestHeaders` sebelum me-launch intent (best effort; player luar tidak dijamin menghormati headers).

### Requirement 24: Dashboard Search & Group Filter

**User Story:** Sebagai pengguna, saya ingin mencari channel dengan teks dan memfilter per kategori, sehingga menemukan channel di playlist besar (>1000 entri) lebih cepat.

#### Acceptance Criteria

1. THE Player_Page SHALL menyediakan input pencarian yang melakukan filter incremental terhadap `searchText` channel (gabungan `name + group + tvgName + tvgId`, lowercase).
2. WHEN user mengetik di input pencarian, THE Player_Page SHALL men-debounce render dengan delay 180 ms sebelum memperbarui daftar.
3. THE Player_Page SHALL menampilkan deretan chip group dengan jumlah channel per group, sorted descending berdasarkan jumlah, maksimum 36 group + chip "Semua".
4. WHEN user mengeklik chip group, THE Player_Page SHALL memfilter daftar channel hanya yang `group` cocok dengan chip yang aktif.
5. WHEN hasil filter melebihi `MAX_VISIBLE_CHANNELS = 120` entri, THE Player_Page SHALL hanya merender 120 entri pertama dan menampilkan footer "(N) channel lain. Pakai pencarian." dengan N = jumlah sisa.
6. WHEN tidak ada channel yang cocok, THE Player_Page SHALL menampilkan empty state "Channel tidak ditemukan".
