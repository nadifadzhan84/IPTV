/*
 * Buffer Tweak - Masamba IPTV
 * Menyuntikkan konfigurasi hls.js yang ramah-buffer untuk live IPTV.
 *
 * Cara kerja:
 *  - Skrip ini WAJIB dimuat SEBELUM player.min.js, dan SETELAH /js/jwplayer.js.
 *  - Kita bungkus factory `jwplayer` sehingga setiap pemanggilan
 *    `jwplayer(...).setup(opts)` mendapat `hlsjsConfig` tambahan yang mengurangi
 *    kemungkinan buffering: buffer lebih panjang, retry agresif, ABR auto.
 *  - Tweak sisi klien tidak akan menolong jika server M3U/HLS-nya sendiri
 *    yang lambat. Ini hanya menambah ketahanan saat jitter / packet loss.
 */
(() => {
  "use strict";

  if (typeof window === "undefined" || typeof window.jwplayer !== "function") return;
  if (window.__masambaJwSetupPatched) return;
  window.__masambaJwSetupPatched = true;

  // Konfigurasi hls.js yang lebih tahan buffering untuk siaran langsung.
  // Nilai-nilai ini konservatif: tidak terlalu agresif sampai memboroskan
  // memori, tapi cukup besar untuk menelan jitter beberapa detik.
  const HLS_TWEAK = {
    // ---- Buffer ----
    maxBufferLength: 60,              // detik (default 30) - target buffer depan
    maxMaxBufferLength: 600,          // detik - batas atas buffer depan
    maxBufferSize: 120 * 1000 * 1000, // 120 MB - batas memori buffer
    backBufferLength: 30,             // detik buffer belakang yg dipertahankan

    // ---- Live ----
    liveSyncDurationCount: 4,         // 4 segmen di belakang live edge (lebih stabil)
    liveMaxLatencyDurationCount: 12,  // batas atas latency sebelum seek ke live
    liveDurationInfinity: true,
    lowLatencyMode: false,            // matikan LL-HLS untuk IPTV biasa (lebih robust)

    // ---- ABR (adaptive bitrate) ----
    startLevel: -1,                   // -1 = auto pilih kualitas berdasar bandwidth
    capLevelToPlayerSize: true,       // jangan ambil 4K kalau player kecil
    abrEwmaDefaultEstimate: 1_000_000, // estimasi awal 1 Mbps (start lebih cepat)
    abrBandWidthFactor: 0.9,          // hemat 10% dari bandwidth ukur
    abrBandWidthUpFactor: 0.7,        // konservatif saat naik kualitas
    testBandwidth: false,             // skip uji bandwidth -> startup lebih cepat

    // ---- Retry agresif (network IPTV sering glitch) ----
    manifestLoadingMaxRetry: 6,
    manifestLoadingRetryDelay: 500,
    manifestLoadingMaxRetryTimeout: 64000,
    levelLoadingMaxRetry: 6,
    levelLoadingRetryDelay: 500,
    levelLoadingMaxRetryTimeout: 64000,
    fragLoadingMaxRetry: 8,
    fragLoadingRetryDelay: 500,
    fragLoadingMaxRetryTimeout: 64000,

    // ---- Performa ----
    enableWorker: true,               // parsing di Web Worker
    progressive: true,                // proses fragmen secara progresif

    // ---- Toleransi gap ----
    nudgeMaxRetry: 10,                // lebih banyak coba mendorong saat stuck
    maxFragLookUpTolerance: 0.25,
  };

  // Opsi tambahan tingkat jwplayer (untuk sumber HLS asli/Shaka).
  const JW_TWEAK = {
    liveTimeout: 0,           // jangan auto-stop saat live diam sebentar
    preload: "auto",          // mulai unduh segera
  };

  const deepMerge = (a, b) => {
    if (!a || typeof a !== "object") return Array.isArray(b) ? b.slice() : { ...(b || {}) };
    if (!b || typeof b !== "object") return Array.isArray(a) ? a.slice() : { ...a };
    const out = Array.isArray(a) ? a.slice() : { ...a };
    for (const k of Object.keys(b)) {
      const av = a[k];
      const bv = b[k];
      if (av && typeof av === "object" && bv && typeof bv === "object" && !Array.isArray(av) && !Array.isArray(bv)) {
        out[k] = deepMerge(av, bv);
      } else {
        out[k] = bv;
      }
    }
    return out;
  };

  const applyTweak = (opts) => {
    if (!opts || typeof opts !== "object") return opts;
    // Hormati setting eksplisit user: tweak kita jadi default, opts user menang.
    const merged = { ...JW_TWEAK, ...opts };
    merged.hlsjsConfig = deepMerge(HLS_TWEAK, opts.hlsjsConfig || {});
    return merged;
  };

  const originalJw = window.jwplayer;

  const wrapped = function (...args) {
    const instance = originalJw.apply(this, args);
    if (!instance || typeof instance.setup !== "function" || instance.__masambaSetupWrapped) {
      return instance;
    }
    instance.__masambaSetupWrapped = true;
    const originalSetup = instance.setup.bind(instance);
    instance.setup = (opts) => originalSetup(applyTweak(opts));
    return instance;
  };

  // Salin properti statis (jwplayer.version, jwplayer.api, dll.) ke wrapper.
  for (const k of Object.keys(originalJw)) {
    try {
      wrapped[k] = originalJw[k];
    } catch (_) {
      /* noop */
    }
  }
  Object.setPrototypeOf(wrapped, Object.getPrototypeOf(originalJw));

  window.jwplayer = wrapped;
})();
