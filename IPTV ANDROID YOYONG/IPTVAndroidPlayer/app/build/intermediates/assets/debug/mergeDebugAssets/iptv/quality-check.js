/*
 * Quality Checkmark
 * Menandai level kualitas yang sedang aktif (Auto/1080p/720p/...) dengan
 * tanda centang di samping labelnya. Bekerja walau player tidak konsisten
 * memakai aria-checked / jw-settings-item-active.
 *
 * Cara kerja:
 *  - Tunggu instance jwplayer siap.
 *  - Pasang listener ke event level (level berubah & menu render).
 *  - Saat menu kualitas terbuka di DOM, cocokkan label item dengan
 *    `getCurrentQuality()` / `getQualityLevels()` lalu beri kelas
 *    `masamba-quality-active` ke item yang cocok.
 */
(() => {
  "use strict";

  const ACTIVE_CLASS = "masamba-quality-active";

  const isJwReady = () =>
    typeof window.jwplayer === "function" &&
    (() => {
      try {
        return !!window.jwplayer().getQualityLevels;
      } catch (_) {
        return false;
      }
    })();

  const getInstance = () => {
    try {
      return window.jwplayer();
    } catch (_) {
      return null;
    }
  };

  const getActiveLabel = () => {
    const jw = getInstance();
    if (!jw || typeof jw.getQualityLevels !== "function") return null;
    let levels;
    try {
      levels = jw.getQualityLevels();
    } catch (_) {
      return null;
    }
    if (!levels || !levels.length) return null;
    let idx = -1;
    try {
      idx = jw.getCurrentQuality();
    } catch (_) {
      idx = -1;
    }
    if (idx < 0 || idx >= levels.length) return null;
    const lvl = levels[idx];
    if (!lvl) return null;
    return (lvl.label || "").toString().trim();
  };

  const findQualitySubmenu = () => {
    return (
      document.querySelector(".jw-settings-submenu.jw-settings-submenu-quality") ||
      document.querySelector(".jw-settings-submenu-quality") ||
      null
    );
  };

  const refreshCheck = () => {
    const submenu = findQualitySubmenu();
    if (!submenu) return;
    const activeLabel = getActiveLabel();
    const items = submenu.querySelectorAll(
      ".jw-settings-content-item, .jw-submenu-topic, button[role='menuitemradio'], button"
    );
    if (!items.length) return;

    items.forEach((it) => it.classList.remove(ACTIVE_CLASS));

    let target = null;

    // 1) coba match by label
    if (activeLabel) {
      items.forEach((it) => {
        if (target) return;
        const txt = (it.textContent || "").trim();
        if (txt === activeLabel || txt.startsWith(activeLabel + " ")) {
          target = it;
        }
      });
    }

    // 2) fallback: ambil item yang punya atribut aria-checked=true
    if (!target) {
      items.forEach((it) => {
        if (target) return;
        if (it.getAttribute("aria-checked") === "true") target = it;
      });
    }

    // 3) fallback: ambil item dengan kelas yang mengandung "active"
    if (!target) {
      items.forEach((it) => {
        if (target) return;
        const cls = it.className || "";
        if (typeof cls === "string" && /active|selected|current/i.test(cls)) {
          target = it;
        }
      });
    }

    // 4) fallback: kalau tidak ada label aktif (live tanpa quality info), tandai "Auto"
    if (!target) {
      items.forEach((it) => {
        if (target) return;
        const txt = (it.textContent || "").trim();
        if (/^auto\b/i.test(txt)) target = it;
      });
    }

    if (target) target.classList.add(ACTIVE_CLASS);
  };

  let scheduled = 0;
  const schedule = () => {
    cancelAnimationFrame(scheduled);
    scheduled = requestAnimationFrame(refreshCheck);
  };

  const bindPlayerEvents = () => {
    const jw = getInstance();
    if (!jw || jw.__masambaQualityBound) return;
    jw.__masambaQualityBound = true;
    const evts = [
      "ready",
      "playlistItem",
      "levels",
      "levelsChanged",
      "visualQuality",
      "qualityChange",
      "play",
    ];
    evts.forEach((e) => {
      try {
        jw.on(e, schedule);
      } catch (_) {
        /* noop */
      }
    });
  };

  let waitTimer = 0;
  const waitForJw = () => {
    if (isJwReady()) {
      bindPlayerEvents();
      schedule();
    } else {
      clearTimeout(waitTimer);
      waitTimer = setTimeout(waitForJw, 500);
    }
  };

  const bootstrap = () => {
    waitForJw();
    const observer = new MutationObserver(() => {
      // Saat submenu kualitas dimasukkan/diperbarui di DOM, refresh.
      if (findQualitySubmenu()) schedule();
      // Kadang jwplayer baru muncul setelah playlist dipilih
      if (!isJwReady()) return;
      bindPlayerEvents();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Re-check saat user klik di area player (mungkin buka menu kualitas)
    document.addEventListener("click", schedule, true);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
