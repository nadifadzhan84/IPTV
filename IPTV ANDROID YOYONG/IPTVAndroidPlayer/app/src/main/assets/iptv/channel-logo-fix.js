/*
 * Channel Logo Fix - Masamba IPTV
 * Mengganti ikon "?" (gambar logo channel yang gagal dimuat) dengan logo SVG
 * yang dirancang sesuai nama channel: warna brand + inisial/nomor saluran.
 *
 * Cara kerja:
 *  - Memantau setiap <img> di dalam #playlist .channel .logo
 *  - Jika gambar gagal dimuat (error), atau ukuran natural-nya 0,
 *    maka src diganti dengan SVG inline (data URI) berisi inisial channel
 *    dengan warna brand yang sesuai (BBC, beIN, TSN, dst).
 *  - Untuk channel yang tidak dikenal, dipakai palet warna deterministik
 *    berdasar hash nama, jadi setiap channel tetap punya warna unik.
 */
(() => {
  "use strict";

  // ----- Brand color overrides (regex name match) -----
  const BRAND_COLORS = [
    { match: /\bbbc\s*news\b/i, bg: "#bb1919", fg: "#ffffff" },
    { match: /\bbbc\b/i, bg: "#000000", fg: "#ffffff" },
    { match: /\bbein\b/i, bg: "#5a1e1e", fg: "#ffd200" },
    { match: /\btsn\b/i, bg: "#e3001b", fg: "#ffffff" },
    { match: /\bespn\b/i, bg: "#d82027", fg: "#ffffff" },
    { match: /\bfox\s*sports?\b/i, bg: "#0b9444", fg: "#ffffff" },
    { match: /\bfox\b/i, bg: "#003478", fg: "#ffffff" },
    { match: /\bcnn\b/i, bg: "#cc0000", fg: "#ffffff" },
    { match: /\bsky\s*sports?\b/i, bg: "#ee2737", fg: "#ffffff" },
    { match: /\bsky\b/i, bg: "#0072c9", fg: "#ffffff" },
    { match: /\bnbc\b/i, bg: "#0a3d62", fg: "#ffffff" },
    { match: /\babc\b/i, bg: "#000000", fg: "#ffffff" },
    { match: /\bcbs\b/i, bg: "#003366", fg: "#ffffff" },
    { match: /\btvri\b/i, bg: "#0066cc", fg: "#ffffff" },
    { match: /\bsctv\b/i, bg: "#003399", fg: "#ffffff" },
    { match: /\bindosiar\b/i, bg: "#cc0000", fg: "#ffffff" },
    { match: /\bantv\b/i, bg: "#ff7f00", fg: "#ffffff" },
    { match: /\btv\s*one\b|\btvone\b/i, bg: "#cc0000", fg: "#ffffff" },
    { match: /\bmetro\s*tv\b/i, bg: "#003366", fg: "#ffffff" },
    { match: /\brcti\b/i, bg: "#0033a0", fg: "#ffffff" },
    { match: /\bmnctv\b|\bmnc\s*tv\b/i, bg: "#cc0000", fg: "#ffffff" },
    { match: /\btrans\s*7\b/i, bg: "#000080", fg: "#ffffff" },
    { match: /\btrans\s*tv\b|\btransmedia\b/i, bg: "#1f3a93", fg: "#ffffff" },
    { match: /\bgtv\b/i, bg: "#ff0000", fg: "#ffffff" },
    { match: /\binews\b/i, bg: "#cc0000", fg: "#ffffff" },
    { match: /\bnet\.?\s*tv\b|\bnet\s*\d/i, bg: "#ff6600", fg: "#ffffff" },
    { match: /\beuronews\b/i, bg: "#0064a8", fg: "#ffffff" },
    { match: /\bdiscovery\b/i, bg: "#004fa3", fg: "#ffffff" },
    { match: /\b(natgeo|national\s*geographic)\b/i, bg: "#ffcc00", fg: "#000000" },
    { match: /\bhbo\b/i, bg: "#000000", fg: "#ffffff" },
    { match: /\bdazn\b/i, bg: "#f8f000", fg: "#000000" },
    { match: /\beurosport\b/i, bg: "#0f1c4d", fg: "#ffd200" },
    { match: /\b(canal\+|canal\s*plus)\b/i, bg: "#000000", fg: "#ffffff" },
    { match: /\bal\s*jazeera\b/i, bg: "#fbb040", fg: "#000000" },
    { match: /\btnt\b/i, bg: "#ffd400", fg: "#000000" },
    { match: /\bmtv\b/i, bg: "#ff0000", fg: "#ffffff" },
    { match: /\bnickelodeon\b|\bnick\b/i, bg: "#ff6600", fg: "#ffffff" },
    { match: /\bcartoon\s*network\b/i, bg: "#000000", fg: "#ffffff" },
    { match: /\bdisney\b/i, bg: "#1f3a93", fg: "#ffffff" },
    { match: /\bnetflix\b/i, bg: "#e50914", fg: "#ffffff" },
    { match: /\bamazon\b|\bprime\s*video\b/i, bg: "#00a8e1", fg: "#ffffff" },
    { match: /\bapple\s*tv\b/i, bg: "#000000", fg: "#ffffff" },
    { match: /\bvideoland\b|\bspotv\b/i, bg: "#0046ff", fg: "#ffffff" },
    { match: /\bnhk\b/i, bg: "#ee2737", fg: "#ffffff" },
    { match: /\bkbs\b/i, bg: "#003da5", fg: "#ffffff" },
    { match: /\bsbs\b/i, bg: "#0033a0", fg: "#ffffff" },
    { match: /\barirang\b/i, bg: "#0066cc", fg: "#ffffff" },
    { match: /\bcctv\b/i, bg: "#cc0000", fg: "#ffffff" },
  ];

  // Palet warna deterministik untuk channel yang tidak dikenal
  const PALETTE = [
    "#1f6feb", "#d4380d", "#0f9b6e", "#722ed1",
    "#fa8c16", "#13c2c2", "#eb2f96", "#52c41a",
    "#2f54eb", "#fa541c", "#1890ff", "#faad14",
    "#a0184a", "#0050b3", "#876800", "#08979c",
  ];

  const ORDINAL_TO_NUM = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
    un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5,
    satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5,
  };

  const stableHash = (str) => {
    let h = 0;
    for (let i = 0; i < str.length; i += 1) {
      h = (h * 31 + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  };

  const stripCountrySuffix = (name) =>
    String(name || "")
      .replace(/\s*\([^)]*\)\s*$/g, "")
      .replace(/\s*\[[^\]]*\]\s*$/g, "")
      .trim();

  // Hilangkan kualitas/spec di akhir: HD, FHD, UHD, 4K, SD, ᴴᴰ
  const stripQualityTags = (name) =>
    name
      .replace(/\b(?:hd|fhd|uhd|sd|4k|hevc|h\.?265|raw|backup|live|24\/7|premium)\b/gi, "")
      .replace(/[ᴴᴰ\u00B0]+/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

  const acronymOf = (str) => {
    const words = str.split(/[\s\-_/.]+/).filter(Boolean);
    if (words.length === 0) return "TV";
    if (words.length === 1) {
      const w = words[0];
      if (/[A-Z]{2,}/.test(w)) return w.slice(0, 5);
      return w.slice(0, 4).toUpperCase();
    }
    const first = words[0];
    if (/[A-Z]{2,}/.test(first) && first.length <= 6) {
      return first.slice(0, 5);
    }
    return words
      .slice(0, 4)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
  };

  const computeInitials = (rawName) => {
    let name = stripQualityTags(stripCountrySuffix(rawName));
    if (!name) return "TV";

    const words = name.split(/\s+/).filter(Boolean);

    // Konversi ordinal di akhir menjadi angka: "BBC One" -> "BBC 1"
    if (words.length > 0) {
      const last = words[words.length - 1].toLowerCase();
      if (ORDINAL_TO_NUM[last]) {
        words[words.length - 1] = String(ORDINAL_TO_NUM[last]);
      }
    }

    const lastWord = words[words.length - 1] || "";
    if (/^\d+$/.test(lastWord) && words.length > 1) {
      // Pakai brand di kata pertama + nomor saluran
      const first = words[0];
      const firstShort = /[A-Z]{2,}/.test(first) ? first.slice(0, 5) : first.slice(0, 4);
      return (firstShort + lastWord).slice(0, 6);
    }

    return acronymOf(words.join(" ")).slice(0, 5);
  };

  const colorsFor = (name) => {
    const cleaned = stripQualityTags(stripCountrySuffix(name));
    for (const rule of BRAND_COLORS) {
      if (rule.match.test(cleaned) || rule.match.test(name)) {
        return { bg: rule.bg, fg: rule.fg };
      }
    }
    const idx = stableHash((cleaned || name).toLowerCase()) % PALETTE.length;
    return { bg: PALETTE[idx], fg: "#ffffff" };
  };

  const buildLogoDataUri = (name) => {
    const initials = computeInitials(name);
    const { bg, fg } = colorsFor(name);
    const len = initials.length;
    const fontSize = len <= 2 ? 60 : len <= 3 ? 48 : len <= 4 ? 38 : 30;
    const safeText = initials
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
      `<stop offset="0" stop-color="${bg}" stop-opacity="1"/>` +
      `<stop offset="1" stop-color="${bg}" stop-opacity="0.78"/>` +
      "</linearGradient></defs>" +
      '<rect width="128" height="128" rx="14" ry="14" fill="url(#g)"/>' +
      `<text x="64" y="68" font-family="-apple-system,Segoe UI,Roboto,Arial,sans-serif" ` +
      `font-weight="800" font-size="${fontSize}" fill="${fg}" ` +
      `text-anchor="middle" dominant-baseline="middle" letter-spacing="-1">` +
      `${safeText}</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  };

  const getChannelName = (channel) => {
    const node = channel.querySelector(".ch-name");
    if (node && node.textContent.trim()) return node.textContent.trim();
    return (channel.dataset && channel.dataset.id) || "TV";
  };

  const isBroken = (img) => {
    const src = img.getAttribute("src") || "";
    if (!src.trim()) return true;
    if (img.complete && img.naturalWidth === 0 && img.naturalHeight === 0) return true;
    return false;
  };

  const applyFallback = (img) => {
    if (img.dataset.masambaLogoFixed === "1") return;
    const channel = img.closest(".channel");
    if (!channel) return;
    const name = getChannelName(channel);
    img.dataset.masambaLogoFixed = "1";
    img.removeAttribute("srcset");
    img.alt = name;
    img.src = buildLogoDataUri(name);
  };

  const attachWatcher = (img) => {
    if (img.dataset.masambaLogoBound === "1") return;
    img.dataset.masambaLogoBound = "1";

    if (isBroken(img)) {
      applyFallback(img);
      return;
    }

    img.addEventListener("error", () => applyFallback(img));
    img.addEventListener("load", () => {
      if (img.naturalWidth === 0 && img.naturalHeight === 0) {
        applyFallback(img);
      }
    });
  };

  const scanLogos = (root) => {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll("#playlist .channel .logo img").forEach(attachWatcher);
  };

  const handleMutations = (mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (!node || node.nodeType !== 1) continue;
        if (node.matches && node.matches("#playlist .channel .logo img, .channel .logo img")) {
          attachWatcher(node);
        }
        if (node.querySelectorAll) {
          node.querySelectorAll(".channel .logo img").forEach(attachWatcher);
        }
      }
      // Pantau perubahan atribut src (player kadang mengganti src setelah render)
      if (m.type === "attributes" && m.target && m.target.tagName === "IMG") {
        const img = m.target;
        if (img.closest && img.closest("#playlist .channel .logo")) {
          if (img.dataset.masambaLogoFixed !== "1" && isBroken(img)) {
            applyFallback(img);
          }
        }
      }
    }
  };

  const init = () => {
    scanLogos();
    const observer = new MutationObserver(handleMutations);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src"],
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
