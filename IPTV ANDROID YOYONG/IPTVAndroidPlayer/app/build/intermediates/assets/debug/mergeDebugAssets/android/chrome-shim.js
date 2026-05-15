(function () {
  "use strict";

  var manifest = {
    name: "Yoyong Masamba TV",
    version: "11.0.0"
  };
  var messages = window.__CHROME_MESSAGES__ || {};
  var stores = {
    local: {},
    sync: {}
  };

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
        // Re-affirm donor flags so any code that resets them gets overridden
        if (area === "local") {
          stores[area].lk = true;
          stores[area].ld = true;
          stores[area].lds = true;
        }
        if (callback) {
          setTimeout(callback, 0);
        }
        return Promise.resolve();
      },
      remove: function (keys, callback) {
        (Array.isArray(keys) ? keys : [keys]).forEach(function (key) {
          delete stores[area][key];
        });
        if (area === "local") {
          stores[area].lk = true;
          stores[area].ld = true;
          stores[area].lds = true;
        }
        if (callback) {
          setTimeout(callback, 0);
        }
        return Promise.resolve();
      },
      clear: function (callback) {
        stores[area] = (area === "local") ? { lk: true, ld: true, lds: true } : {};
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

    // Light text rewrite — only renames (no DOM manipulation)
    message = message.replace(/donor/g, "Masamba").replace(/Donor/g, "Masamba");

    return message;
  }

  function assetUrl(path) {
    if (!path) {
      return "https://appassets.androidplatform.net/";
    }
    return new URL(String(path).replace(/^\/+/, ""), "https://appassets.androidplatform.net/").href;
  }

  // Default storage: donor/license flags ALWAYS TRUE so paywall code thinks user is a donor
  stores.local = {
    enabled: true,
    autoLowLatency: false,
    audioLang: "en",
    epgEnabled: false,
    epgKeypress: true,
    epgDays: 0,
    compressorEnabled: false,
    smartBuffer: true,
    lk: true,
    ld: true,
    lds: true,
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
})();
