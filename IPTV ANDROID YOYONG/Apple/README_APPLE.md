# Yoyong Masamba TV untuk iOS, iPadOS, dan Mac

Project Apple ada di:

`Apple/YoyongMasambaTV.xcodeproj`

Target ini dibuat sebagai aplikasi iOS dengan dukungan Mac Catalyst, jadi bisa dibuild dari Xcode untuk:

- iPhone
- iPad
- Mac Apple Silicon / Intel lewat Mac Catalyst

## Cara build di Mac

1. Copy seluruh folder project ini ke Mac.
2. Buka `Apple/YoyongMasambaTV.xcodeproj` dengan Xcode.
3. Pilih target `YoyongMasambaTV`.
4. Di tab `Signing & Capabilities`, pilih Apple Developer Team milik Anda.
5. Pilih device:
   - iPhone/iPad simulator atau device fisik untuk iOS.
   - `My Mac (Mac Catalyst)` untuk versi Mac.
6. Tekan Run atau Archive.

## Catatan teknis

- App Apple memakai asset web, playlist, EPG, CSS, dan JavaScript yang sama dari Android:
  `IPTVAndroidPlayer/app/src/main/assets`
- WKWebView Apple tidak punya API yang sama dengan Android `shouldInterceptRequest`, jadi versi Apple memakai local HTTP/proxy kecil di Swift.
- Default playlist lokal dan asset lokal otomatis diarahkan ke server lokal app.
- Beberapa stream IPTV tetap tergantung dukungan codec, DRM, dan aturan CORS/provider di iOS/macOS.

## File utama

- `YoyongMasambaTVApp.swift`: entry app.
- `ContentView.swift`: layar awal dan loader.
- `PlayerWebView.swift`: WKWebView, bridge JavaScript, proxy fetch/XHR.
- `AssetHTTPServer.swift`: local server untuk asset dan proxy stream.
