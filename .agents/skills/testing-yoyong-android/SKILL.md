---
name: testing-yoyong-android
description: Test the Yoyong-Masamba-TV Android IPTV app end-to-end in an emulator. Use when verifying playback/UI changes in IPTVAndroidPlayer (player.html / brand.js / MainActivity.java).
---

# Testing Yoyong-Masamba-TV (Android)

## What this app is
- Android WebView shell at `IPTV ANDROID YOYONG/IPTVAndroidPlayer/`.
- Main UI is `assets/iptv/player.html` + `assets/android/brand.js`. Playback is normally JWPlayer inside the WebView.
- For raw Xtream / MPEG-TS / RTSP streams, `MainActivity.java` runs a parallel native ExoPlayer (Media3 1.4.1) via the `AndroidBridge.playNativePlayer` bridge.
- Bundled playlist: `app/src/main/assets/IPTV INDONESIA.m3u` (467 entries, ~14 groups).

## Build
```bash
cd "IPTV ANDROID YOYONG/IPTVAndroidPlayer"
export ANDROID_HOME=$HOME/android-sdk
export PATH=$HOME/opt/gradle-8.7/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH
gradle --no-daemon --console=plain clean assembleDebug
```
Output: `app/build/outputs/apk/debug/app-debug.apk`.

**Always run `clean` before `assembleDebug` if you bumped `versionCode`/`versionName`.** Without `clean`, gradle reuses cached manifest output and the APK keeps the old version. Verify with:
```bash
$ANDROID_HOME/build-tools/35.0.0/aapt dump badging app/build/outputs/apk/debug/app-debug.apk | head -1
```

## Install on emulator
```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
If you see `INSTALL_FAILED_UPDATE_INCOMPATIBLE` (signature mismatch), uninstall first:
```bash
adb uninstall com.iptv.androidplayer && adb install app/build/outputs/apk/debug/app-debug.apk
```
This is expected when switching between the user's release-keyed v20 APK and Devin's debug-keyed builds — they're signed with different keystores.

Verify the version actually installed:
```bash
adb shell dumpsys package com.iptv.androidplayer | grep -E "versionName|versionCode"
```

## Emulator setup
```bash
# Create AVD if missing (landscape, API 35)
$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager create avd -n yoyong_test \
  -k "system-images;android-35;google_apis;x86_64" --device "tv_1080p" --force
# Start in foreground (headless)
$ANDROID_HOME/emulator/emulator -avd yoyong_test -no-snapshot-save -no-boot-anim -no-audio -gpu swiftshader_indirect -accel on -cores 2 &
# Wait for boot
adb wait-for-device && while [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" != "1" ]; do sleep 3; done
```
KVM permission may need:
```bash
sudo -n gpasswd -a $USER kvm && sudo -n chmod 666 /dev/kvm
```

## Critical pitfall — the soft IME hangs the emulator
The dashboard has a "Cari channel" (search) input. **Do NOT tap it.** On nested-virt emulators, focusing the input opens a stylus/handwriting popup that triggers system-level ANR ("Process system isn't responding" + "Yoyong Masamba TV isn't responding"), often unrecoverable without `adb reboot`.

Always navigate with tap-only via the group-tab strip:
1. Tap **Menu** (top right of WebView player) to open the dashboard.
2. The horizontal tab strip below "Yoyong Lokal" is scrollable — drag right-to-left to reveal hidden tabs (`Knowledge`, `Music`, `ESPN Family`, `Fox Sports`, `Indonesia (Web Stream)`, `Sports | NZ`, `Hub Premier`, `Indonesia (Digital)`, `Info`).
3. Tap the group tab → tap the channel card.

If the IME does pop up by accident, kill via `adb shell input keyevent KEYCODE_BACK` first; if the system ANR appears, `adb reboot` is the fastest recovery.

## Telling JWPlayer apart from native ExoPlayer
The native player and JWPlayer look superficially similar (both render video full-screen). Distinguish them by the **top-right chrome overlay**:

- **JWPlayer (WebView)** — shows Menu / Favorite / External-Open buttons in the top right. Channel sidebar on left is visible. The player area is bounded by the channel sidebar.
- **Native ExoPlayer (`PlayerView`)** — shows a single `X` close button in the top right. No channel sidebar — PlayerView fills the screen.

An additional check: when the native path is taken, a Toast with substring `native player` fires (exact strings: `Memutar via native player` / `Xtream/raw stream dibuka dengan native player`). The toast self-dismisses within ~2 s; if you missed it, search `adb logcat` for `Toast already killed pkg=com.iptv.androidplayer` as indirect evidence.

## Canonical test channels
- **Native-player target (raw Xtream / MPEG-TS):** `Knowledge` group → first card `National Geographic (United States)`. URL has no `.m3u8`/`.mpd` extension → routes to native.
- **Regression target (HLS `.m3u8`):** `Indonesia (IPTV)` group → first card `TVRI Nasional`. Stays in JWPlayer.
- **Optional:** `Indonesia (Web Stream)` group → channels there often have `.m3u8` and exercise referer/UA headers.

The NatGeo origin `http://aflaxtv.xyz:8080` may go offline; if pings fail, try a different `Knowledge` entry that uses a similar Xtream URL shape, or substitute any URL matching `http(s)://host:non-standard-port/segments/.../id-or-token` (no web-extension last segment).

## Useful logcat filters
```bash
adb logcat -d -t 2000 | grep -iE "native player|playNative|memutar|fallback|MediaSource|TsExtractor|HlsMedia|DashMedia|onPlayerError|chromium.*console|toast"
```

## Reporting
- Always attach a screenshot of the **distinguishing chrome** (the `X` overlay vs. JW Menu) as evidence — without it, viewers can't tell which player rendered the frame.
- For the regression channel, take the screenshot *after* manually tapping the JW play button if autoplay isn't kicking in — emulator audio/visual policies sometimes block autoplay.

## Out of scope by default
- DASH `.mpd` playback — no DASH entries in the bundled playlist.
- RTSP — no RTSP entries.
- Production release path — debug APK is unsigned by `yoyong-release.jks`; do **not** upload debug APKs to the Cloudflare update worker (it will reject them).

## Devin Secrets Needed
- None for this skill. (Emulator runs locally; APK build needs no secrets; bundled playlist origins are public/Xtream.)
