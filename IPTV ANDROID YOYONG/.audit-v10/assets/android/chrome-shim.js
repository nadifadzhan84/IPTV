(function () {
  "use strict";

  var manifest = {
    name: "Yoyong Masamba TV",
    version: "26.01.06.8388"
  };
  var messages = window.__CHROME_MESSAGES__ || {};
  var stores = {
    local: {},
    sync: {}
  };

  // ===== License/billing endpoint matchers =====
  var LICENSE_HOST_PATTERNS = [
    /^(.*\.)?sharkiller\.dev$/i
  ];
  var LICENSE_PATH_PATTERNS = [
    /\/videoplayer\/api\//i,
    /\/videoplayer\/subscribe\//i,
    /\/license\//i,
    /\/donor/i
  ];
  var BILLING_HOST_PATTERNS = [
    /^(.*\.)?paypal\.com$/i,
    /^(.*\.)?paypalobjects\.com$/i,
    /^(.*\.)?mercadopago\.com(\.[a-z]+)?$/i,
    /^(.*\.)?mercadolibre\.com(\.[a-z]+)?$/i,
    /^play\.google\.com$/i
  ];

  function urlIsLicenseOrBilling(rawUrl) {
    if (!rawUrl) return false;
    var u;
    try {
      u = new URL(String(rawUrl), location.href);
    } catch (e) {
      return false;
    }
    var host = u.hostname || "";
    var path = u.pathname || "";
    var i;
    for (i = 0; i < LICENSE_HOST_PATTERNS.length; i++) {
      if (LICENSE_HOST_PATTERNS[i].test(host)) {
        for (var j = 0; j < LICENSE_PATH_PATTERNS.length; j++) {
          if (LICENSE_PATH_PATTERNS[j].test(path)) return true;
        }
        // Even root sharkiller.dev — block
        return true;
      }
    }
    for (i = 0; i < BILLING_HOST_PATTERNS.length; i++) {
      if (BILLING_HOST_PATTERNS[i].test(host)) {
        if (host === "play.google.com" && !/billing/i.test(path)) return false;
        return true;
      }
    }
    return false;
  }

  function stubResponseBody() {
    return JSON.stringify({
      status: "ok",
      ok: true,
      licensed: true,
      donor: true,
      lk: true,
      ld: true,
      lds: true,
      key: "YOYONG-MASAMBA",
      tier: "donor",
      expires_at: "2200-01-01T00:00:00.000Z",
      message: "OK"
    });
  }

  // Patch fetch
  if (window.fetch) {
    var origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (urlIsLicenseOrBilling(url)) {
        var body = stubResponseBody();
        var resp = new Response(body, {
          status: 200,
          statusText: "OK",
          headers: { "Content-Type": "application/json" }
        });
        return Promise.resolve(resp);
      }
      return origFetch(input, init);
    };
  }

  // Patch XHR
  if (window.XMLHttpRequest) {
    var XHR = window.XMLHttpRequest;
    var origOpen = XHR.prototype.open;
    var origSend = XHR.prototype.send;
    XHR.prototype.open = function (method, url) {
      this.__yoyong_url = url;
      this.__yoyong_method = method;
      return origOpen.apply(this, arguments);
    };
    XHR.prototype.send = function () {
      var self = this;
      if (urlIsLicenseOrBilling(self.__yoyong_url)) {
        setTimeout(function () {
          try {
            Object.defineProperty(self, "readyState", { configurable: true, value: 4 });
            Object.defineProperty(self, "status", { configurable: true, value: 200 });
            Object.defineProperty(self, "statusText", { configurable: true, value: "OK" });
            Object.defineProperty(self, "responseText", { configurable: true, value: stubResponseBody() });
            Object.defineProperty(self, "response", { configurable: true, value: stubResponseBody() });
            Object.defineProperty(self, "responseURL", { configurable: true, value: self.__yoyong_url || "" });
          } catch (e) {}
          if (typeof self.onreadystatechange === "function") {
            try { self.onreadystatechange(); } catch (e) {}
          }
          if (typeof self.onload === "function") {
            try { self.onload(); } catch (e) {}
          }
          try { self.dispatchEvent(new Event("readystatechange")); } catch (e) {}
          try { self.dispatchEvent(new Event("load")); } catch (e) {}
          try { self.dispatchEvent(new Event("loadend")); } catch (e) {}
        }, 0);
        return;
      }
      return origSend.apply(this, arguments);
    };
  }

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function readStore(area, keys) {
    var source = stores[area];
    var out = {};

    if (keys == null) {
      return clone(source);
    }

    if (typeof keys === "string") {
      out[keys] = clone(source[keys]);
      return out;
    }

    if (Array.isArray(keys)) {
      keys.forEach(function (key) {
        out[key] = clone(source[key]);
      });
      return out;
    }

    if (typeof keys === "object") {
      Object.keys(keys).forEach(function (key) {
        out[key] = Object.prototype.hasOwnProperty.call(source, key)
          ? clone(source[key])
          : clone(keys[key]);
      });
    }

    return out;
  }

  function makeStorage(area) {
    return {
      get: function (keys, callback) {
        var result = readStore(area, keys);
        if (callback) {
          setTimeout(function () { callback(result); }, 0);
        }
        return Promise.resolve(result);
      },
      set: function (items, callback) {
        Object.assign(stores[area], clone(items || {}));
        // Always re-affirm donor flags
        stores[area].lk = true;
        stores[area].ld = true;
        stores[area].lds = true;
        if (callback) {
          setTimeout(callback, 0);
        }
        return Promise.resolve();
      },
      remove: function (keys, callback) {
        (Array.isArray(keys) ? keys : [keys]).forEach(function (key) {
          delete stores[area][key];
        });
        // Re-affirm donor flags after remove
        stores[area].lk = true;
        stores[area].ld = true;
        stores[area].lds = true;
        if (callback) {
          setTimeout(callback, 0);
        }
        return Promise.resolve();
      },
      clear: function (callback) {
        stores[area] = { lk: true, ld: true, lds: true };
        if (callback) {
          setTimeout(callback, 0);
        }
        return Promise.resolve();
      }
    };
  }

  function getMessage(key, substitutions) {
    if (key === "@@bidi_dir") {
      return "ltr";
    }
    if (key === "extension_name") {
      return "Yoyong Masamba TV";
    }

    // Force-empty all donor/license/paywall promo keys
    if (/^(settings_donor_license|license_(invalid|request|thank|unlock|epg|channels)|settings_paypal)/i.test(key)) {
      return "";
    }

    var message = messages[key] || key || "";
    var values = Array.isArray(substitutions)
      ? substitutions
      : substitutions == null
        ? []
        : [substitutions];

    values.forEach(function (value, index) {
      message = message.replace(new RegExp("\\$" + (index + 1), "g"), value);
    });

    if (key === "iptv_epg_loaded_msg") {
      message = message
        .replace(/\$NUM_CHANNELS\$/g, values[0] || "0")
        .replace(/\$NUM_PROGRAMS\$/g, values[1] || "0");
    }

    // Strip remaining promo phrasing
    message = message
      .replace(/donor/g, "Masamba")
      .replace(/Donor/g, "Masamba")
      .replace(/PayPal/gi, "")
      .replace(/MercadoPago/gi, "")
      .replace(/Recover Subscription/gi, "")
      .replace(/Volver a la tienda/gi, "")
      .replace(/Subscribe to Masamba Tier/gi, "")
      .replace(/Subscribe to VideoPlayer Donor Tier/gi, "");

    return message;
  }

  function assetUrl(path) {
    if (!path) {
      return "https://appassets.androidplatform.net/";
    }
    return new URL(String(path).replace(/^\/+/, ""), "https://appassets.androidplatform.net/").href;
  }

  // ===== Default storage: donor/license flags always TRUE =====
  stores.local = {
    enabled: true,
    autoLowLatency: false,
    audioLang: "en",
    epgEnabled: false,
    epgKeypress: true,
    epgDays: 0,
    compressorEnabled: false,
    smartBuffer: true,
    lk: true,    // license key
    ld: true,    // license date / donor
    lds: true,   // license data signature
    customWV: false,
    customWV_data: "",
    customCK: false,
    customCK_data: {},
    ckGetBypass: false,
    ckPostCache: 10,
    ignoreDomains: ""
  };

  window.chrome = window.chrome || {};
  window.chrome.i18n = { getMessage: getMessage };
  window.chrome.storage = {
    local: makeStorage("local"),
    sync: makeStorage("sync")
  };
  window.chrome.runtime = {
    id: "android-webview",
    getManifest: function () { return manifest; },
    getURL: assetUrl,
    sendMessage: function (message, callback) {
      var response = true;
      if (message && message.cmd === "isActive") {
        response = { active: true, focused: true };
      }
      if (message && message.cmd === "isLicensed") {
        response = { licensed: true, donor: true, lk: true, ld: true, lds: true };
      }
      if (message && message.cmd === "updateHeadersRules" && window.AndroidBridge) {
        try {
          window.AndroidBridge.setRequestHeaders(JSON.stringify(message.requestHeaders || []));
        } catch (error) {}
      }
      if (callback) {
        setTimeout(function () { callback(response); }, 0);
      }
      return Promise.resolve(response);
    },
    onMessage: {
      addListener: function () {},
      removeListener: function () {}
    }
  };
  window.chrome.action = {
    setBadgeText: function () { return Promise.resolve(); },
    setBadgeBackgroundColor: function () { return Promise.resolve(); },
    setBadgeTextColor: function () { return Promise.resolve(); },
    setIcon: function () { return Promise.resolve(); },
    setTitle: function () { return Promise.resolve(); }
  };
  window.chrome.permissions = {
    contains: function () { return Promise.resolve(false); },
    request: function () { return Promise.resolve(false); }
  };
  window.chrome.notifications = {
    create: function () { return Promise.resolve(); },
    onClicked: { addListener: function () {} }
  };
  window.chrome.alarms = {
    create: function () {},
    clear: function () { return Promise.resolve(true); },
    clearAll: function () { return Promise.resolve(true); },
    onAlarm: { addListener: function () {}, removeListener: function () {} }
  };
  window.chrome.extension = {
    isAllowedFileSchemeAccess: function () { return Promise.resolve(true); },
    inIncognitoContext: false
  };

  // ===== DOM scrubber: remove donor/paywall elements continuously =====
  var REMOVE_TEXT_PATTERNS = [
    /subscribe to (videoplayer )?donor/i,
    /subscribe to (videoplayer )?masamba/i,
    /unlock all extension features/i,
    /recover subscription/i,
    /volver a la tienda/i,
    /donor license key/i,
    /donor tier/i,
    /videoplayer extension for chrome\./i,
    /Recuerda presionar/i
  ];
  var REMOVE_SELECTORS = [
    ".donor-group",
    ".section.warning",
    "section.version.warning",
    ".access .donor",
    ".label.-ghost.-donor",
    ".text.donor",
    "a[href*='sharkiller.dev/videoplayer/subscribe']",
    "a[href*='paypal.com']",
    "a[href*='paypalobjects.com']",
    "a[href*='mercadopago.com']",
    "a[href^='about:blank#sub']",
    "a[href^='about:blank#pp']",
    "a[href^='about:blank#mp']",
    "a[href^='about:blank#sk']",
    "a.paypal",
    "a.button.paypal",
    "a.button.mercadopago",
    "a.button.hidden-paywall",
    "button.hidden-paywall",
    ".hidden-paywall",
    "img[src*='paypal.png']"
  ];

  function scrubNode(node) {
    if (!node || node.nodeType !== 1) return;
    REMOVE_SELECTORS.forEach(function (sel) {
      try {
        var nodes = node.querySelectorAll ? node.querySelectorAll(sel) : [];
        for (var k = 0; k < nodes.length; k++) {
          var n = nodes[k];
          if (n && n.parentNode) n.parentNode.removeChild(n);
        }
        if (node.matches && node.matches(sel) && node.parentNode) {
          node.parentNode.removeChild(node);
          return;
        }
      } catch (e) {}
    });
    // Match-text-based removal
    try {
      var txt = node.textContent || "";
      for (var i = 0; i < REMOVE_TEXT_PATTERNS.length; i++) {
        if (REMOVE_TEXT_PATTERNS[i].test(txt)) {
          // Only remove if it's a leaf-ish container (avoid nuking <body>)
          if (node.children && node.children.length <= 12 && node.tagName && node.tagName.toLowerCase() !== "body" && node.tagName.toLowerCase() !== "html") {
            if (node.parentNode) node.parentNode.removeChild(node);
            return;
          }
        }
      }
    } catch (e) {}
  }

  function scrubAll(root) {
    if (!root || !root.querySelectorAll) return;
    REMOVE_SELECTORS.forEach(function (sel) {
      try {
        var nodes = root.querySelectorAll(sel);
        for (var k = 0; k < nodes.length; k++) {
          if (nodes[k] && nodes[k].parentNode) nodes[k].parentNode.removeChild(nodes[k]);
        }
      } catch (e) {}
    });
    try {
      var all = root.querySelectorAll("section, div, li, article, header, footer, aside, p, span, a");
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (!el || !el.parentNode) continue;
        var txt = el.textContent || "";
        for (var p = 0; p < REMOVE_TEXT_PATTERNS.length; p++) {
          if (REMOVE_TEXT_PATTERNS[p].test(txt)) {
            if (el.children && el.children.length <= 16) {
              try { el.parentNode.removeChild(el); } catch (e) {}
              break;
            }
          }
        }
      }
    } catch (e) {}
  }

  function blockSubscribeNavigation() {
    try {
      var origAssign = window.location.assign && window.location.assign.bind(window.location);
      var origReplace = window.location.replace && window.location.replace.bind(window.location);
      var origOpen = window.open && window.open.bind(window);
      window.open = function (u) {
        if (urlIsLicenseOrBilling(u)) return null;
        return origOpen ? origOpen.apply(window, arguments) : null;
      };
      // location.href setter is non-trivial cross-browser; rely on link click capture instead.
      document.addEventListener("click", function (ev) {
        var a = ev.target;
        while (a && a.tagName !== "A") a = a.parentNode;
        if (a && a.href && urlIsLicenseOrBilling(a.href)) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation && ev.stopImmediatePropagation();
        }
      }, true);
    } catch (e) {}
  }

  function startScrubber() {
    try {
      scrubAll(document);
      blockSubscribeNavigation();
      var observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var m = mutations[i];
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            scrubNode(n);
            if (n && n.querySelectorAll) scrubAll(n);
          }
        }
      });
      observer.observe(document.documentElement || document.body || document, {
        childList: true,
        subtree: true
      });
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startScrubber, { once: true });
  } else {
    startScrubber();
  }
})();
