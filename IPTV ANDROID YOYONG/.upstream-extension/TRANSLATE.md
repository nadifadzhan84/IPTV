# MPD/M3U8/IPTV/EPG MASAMBA - Terjemahan

Halaman ini adalah versi repo dari halaman terjemahan Crowdin untuk project **MPD/M3U8/IPTV/EPG MASAMBA**.

## Deskripsi

Chrome Extension  
MPD/M3U8/IPTV/EPG MASAMBA

Website:

```text
https://sharkiller.dev/videoplayer/
```

## Detail Project

| Info | Nilai |
| --- | --- |
| Platform asal | Crowdin |
| Project | MPD/M3U8/IPTV/EPG MASAMBA |
| ID Project | 607711 |
| Bahasa sumber | English |
| Jumlah anggota project | 104 |
| Jumlah kata untuk diterjemahkan | 1.159 |

## Status Bahasa

Data berikut mengikuti tampilan dashboard Crowdin pada halaman project.

| Bahasa | Status Terjemahan | Status Approval | Sisa Kata |
| --- | ---: | ---: | ---: |
| Arabic | 97% | 37% | 29 words |
| Chinese Simplified | 57% | 2% | 491 words |
| Chinese Traditional | 100% | 7% | 0 words |
| French | 5% | 1% | 1k words |
| German | 2% | 1% | 1k words |
| Hindi | 12% | 0% | 1k words |
| Italian | 100% | 6% | 0 words |
| Japanese | 100% | 9% | 0 words |

## File Terjemahan Di Repo Ini

File utama teks extension:

```text
_locales/id/messages.json
```

File tambahan untuk teks player/subtitle:

```text
js/translations/id.json
```

## Cara Bantu Terjemahan

1. Fork repo ini.
2. Edit file bahasa yang ingin diperbaiki.
3. Terjemahkan hanya isi field `"message"`.
4. Jangan ubah nama key JSON.
5. Jangan hapus placeholder seperti `$1`, `$count$`, `$NUM_CHANNELS$`, atau `$NUM_PROGRAMS$`.
6. Jangan hapus tag HTML seperti `<span>`, `<br>`, atau `<i>` jika ada.
7. Pastikan JSON tetap valid.
8. Kirim pull request.

Contoh:

```json
"settings_save_button": {
    "message": "Simpan"
}
```

Contoh dengan placeholder:

```json
"subtitle_loaded": {
    "message": "$count$ subtitle dimuat",
    "placeholders": {
        "count": {
            "content": "$1",
            "example": "1"
        }
    }
}
```

Bagian `$count$`, `$1`, dan isi `placeholders` jangan dihapus.

## Catatan

Project Crowdin asli dapat berubah sewaktu-waktu. Halaman ini dibuat agar tombol **Bantu Terjemahan** di extension mengarah ke repo ini, bukan lagi ke Crowdin.

## Kontak

- GitHub: https://github.com/nadifadzhan84
- Telegram: https://t.me/nadifgilangbot
