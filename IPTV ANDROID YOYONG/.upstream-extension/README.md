# MPD/M3U8/IPTV/EPG MASAMBA by YOYONG MASAMBA

Pemutar video berbasis browser untuk membuka stream DASH (`.mpd`), HLS (`.m3u8`), dan playlist IPTV (`.m3u`). Extension ini juga mendukung EPG/XMLTV, subtitle, pengaturan buffer, header custom, serta opsi DRM seperti ClearKey dan Widevine untuk stream yang memang membutuhkan konfigurasi tersebut.

## Fitur Utama

- Memutar link `.mpd`, `.m3u8`, dan `.m3u` langsung di player bawaan.
- IPTV player dengan daftar channel, logo, grup channel, dan pencarian.
- Favorit dan riwayat channel lokal per playlist, terinspirasi dari library AuthoIPTV.
- Dukungan EPG/XMLTV dari `url-tvg`, `tvg-url`, atau `x-tvg-url`.
- Dukungan EPG `.xml` dan `.xml.gz`.
- Subtitle eksternal `.srt` dan `.vtt`.
- Pengaturan audio default, playback rate, mute, fullscreen, dan shortcut keyboard.
- SmartBuffer untuk membantu mengurangi buffering pada live stream.
- Header custom seperti `origin`, `referer`, dan `user-agent`.
- Konfigurasi ClearKey dan Widevine untuk stream legal yang memerlukan DRM.
- Bisa membuka playlist lokal jika izin `Allow access to file URLs` diaktifkan.

## Perubahan Lokal

Paket ini disesuaikan untuk penggunaan Bahasa Indonesia dan beberapa kebutuhan IPTV lokal.

Perubahan yang ada di paket ini:

- Locale default Bahasa Indonesia.
- Teks UI diterjemahkan ke Bahasa Indonesia.
- Tampilan log pemuatan EPG dibuat ringkas agar tidak menumpuk panjang ke bawah.
- Beberapa penyesuaian kecil untuk pemakaian playlist IPTV Indonesia.

## Instalasi di Chrome/Chromium

1. Download atau clone repo ini.
2. Buka `chrome://extensions/`.
3. Aktifkan `Developer mode`.
4. Klik `Load unpacked`.
5. Pilih folder repo ini.
6. Sematkan extension dari menu puzzle agar mudah dibuka.

Jika ingin membuka playlist lokal dari disk:

1. Buka detail extension di `chrome://extensions/`.
2. Aktifkan `Allow access to file URLs`.
3. Buka menu extension, lalu pilih pemutar M3U lokal.

## Cara Pakai

### Membuka Link Stream

Jika extension aktif, link yang berakhiran `.mpd`, `.m3u8`, atau `.m3u` akan diarahkan ke player bawaan.

Contoh:

```text
https://example.com/live/channel.m3u8
https://example.com/live/manifest.mpd
https://example.com/playlist.m3u
```

### Membuka Playlist Lokal

1. Klik ikon extension.
2. Pilih `Putar daftar M3U lokal`.
3. Pilih atau drag-and-drop file `.m3u`.

## Format Playlist M3U

Header `#EXTM3U` harus berada di baris pertama.

Contoh sederhana:

```m3u
#EXTM3U url-tvg="https://example.com/epg.xml,https://example.com/epg.xml.gz"

#EXTINF:-1 tvg-id="Channel1.id" tvg-logo="https://example.com/logo.png" group-title="Nasional", Channel 1
https://example.com/live/channel1.m3u8
```

Tag penting:

- `url-tvg`: daftar URL EPG/XMLTV, pisahkan dengan koma.
- `tvg-id`: ID channel untuk mencocokkan channel dengan data EPG.
- `tvg-logo`: URL logo channel.
- `group-title`: nama grup/kategori channel.
- `player-buffer`: buffer khusus untuk playlist atau channel tertentu.

## EPG/XMLTV

EPG dipakai untuk menampilkan jadwal acara di daftar channel. Gunakan sumber EPG yang relevan dan ukurannya wajar.

Saran:

- Gunakan EPG khusus negara atau provider, bukan file gabungan raksasa.
- Hindari shortlink untuk EPG karena sering terkena proteksi atau redirect.
- Untuk Indonesia, lebih baik memakai sumber EPG Indonesia seperti `epg_ripper_ID1.xml.gz` atau sumber XMLTV Indonesia lain yang masih aktif.
- Jika muncul `Ukuran file kebesaran`, berarti file EPG terlalu besar untuk diproses browser.
- Jika muncul `EPG kosong`, biasanya file tidak punya channel/program yang cocok dengan `tvg-id` playlist.
- Jika muncul `HTTP Error`, server EPG menolak request atau URL sudah mati.

Contoh header EPG yang lebih aman untuk playlist Indonesia:

```m3u
#EXTM3U url-tvg="https://raw.githubusercontent.com/apistech/project/refs/heads/main/ApisTECH.xml,https://epgshare01.online/epgshare01/epg_ripper_ID1.xml.gz,https://www.open-epg.com/files/indonesia1.xml,https://raw.githubusercontent.com/AqFad2811/epg/refs/heads/main/indonesia.xml"
```

## Header Custom

Beberapa stream membutuhkan header tertentu. Format yang umum dipakai:

```m3u
#KODIPROP:inputstream.adaptive.stream_headers=origin=https://example.com
#KODIPROP:inputstream.adaptive.stream_headers=referer=https://example.com/
#KODIPROP:inputstream.adaptive.stream_headers=user-agent=Mozilla/5.0
#EXTINF:-1 tvg-logo="https://example.com/logo.png" group-title="Live TV", Channel Dengan Header
https://example.com/live/channel.m3u8
```

## DRM

Extension mendukung konfigurasi ClearKey dan Widevine untuk stream yang memang legal dan Anda punya hak aksesnya.

Contoh ClearKey:

```m3u
#KODIPROP:inputstream.adaptive.license_type=clearkey
#KODIPROP:inputstream.adaptive.license_key=0123456789abcdef0123456789abcdef:fedcba9876543210fedcba9876543210
#EXTINF:-1 group-title="DRM", Channel ClearKey
https://example.com/live/manifest.mpd
```

Contoh Widevine:

```m3u
#KODIPROP:inputstream.adaptive.license_type=com.widevine.alpha
#KODIPROP:inputstream.adaptive.license_key=https://example.com/widevine/license
#EXTINF:-1 group-title="DRM", Channel Widevine
https://example.com/live/manifest.mpd
```

## Struktur Folder

```text
.
├── background.js
├── manifest.json
├── iptv/
│   ├── player.html
│   ├── player.min.css
│   └── player.min.js
├── pages/
│   ├── options.html
│   ├── settings.html
│   ├── clearkey.html
│   └── welcome.html
├── js/
│   ├── jwplayer.js
│   ├── provider.hlsjs.js
│   ├── provider.shaka.js
│   └── subtitle.js
└── _locales/
    └── id/
        └── messages.json
```

## Troubleshooting

### Playlist lokal tidak bisa dibuka

Aktifkan `Allow access to file URLs` di detail extension.

### Channel tidak muncul EPG

Pastikan `tvg-id` di playlist sama dengan ID channel di file XMLTV.

### EPG lama masih muncul error

Tutup tab IPTV lama, reload extension, lalu buka ulang playlist. Tab lama bisa masih menyimpan proses lama.

### Stream gagal diputar

Cek apakah stream butuh header custom, format dipaksa (`mpd` atau `m3u8`), DRM, atau URL sudah mati.

## Catatan Legal

Repo ini tidak menyediakan channel, stream, atau konten siaran. Pengguna bertanggung jawab memastikan playlist dan stream yang dipakai legal serta sesuai hak akses masing-masing.

File sumber upstream mencantumkan lisensi `CC BY-NC-ND 4.0`. Jika Anda mendistribusikan modifikasi, pastikan distribusi tersebut sesuai dengan lisensi upstream atau sudah memiliki izin yang diperlukan.
