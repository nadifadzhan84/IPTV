(function () {
  "use strict";

  var DEFAULT_PLAYLIST_URL = "https://appassets.androidplatform.net/IPTV%20INDONESIA.m3u";
  var DEFAULT_EPG_URL = "https://appassets.androidplatform.net/android/epg-indonesia.xml";
  var OLD_PLAYLIST_KEY = "ym_online_playlist_url";
  var PLAYLISTS_KEY = "ym_playlists_v2";
  var ACTIVE_PLAYLIST_KEY = "ym_active_playlist_id";
  var FAVORITES_KEY = "ym_favorites_v2";
  var RECENTS_KEY = "ym_recent_channels_v2";
  var SETTINGS_KEY = "ym_settings_v2";
  var PIN_HASH_KEY = "ym_parental_pin_hash";
  var MAX_VISIBLE_CHANNELS = 120;
  var SEARCH_RENDER_DELAY = 180;
  var searchRenderTimer = 0;

  var EXTERNAL_PACKAGES = {
    vlc: "org.videolan.vlc",
    mx: "com.mxtech.videoplayer.ad",
    mxpro: "com.mxtech.videoplayer.pro"
  };

  var state = {
    channels: [],
    channelsById: {},
    channelsByUrl: {},
    epgByChannel: {},
    epgUrl: DEFAULT_EPG_URL,
    epgStatus: "Memuat EPG...",
    epgLoaded: false,
    epgLoading: false,
    playlistStatus: "Memuat playlist...",
    currentChannel: null,
    dashboardTab: "live",
    search: "",
    group: "all",
    groupStats: [],
    nowNextCache: {},
    nowNextCacheMinute: -1,
    favorites: {},
    recents: [],
    settings: {
      lockAdult: true,
      lockApp: false
    },
    parentalUnlocked: false,
    pinCallback: null
  };

  function loadJson(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function normalizeText(value) {
    return String(value == null ? "" : value).toLowerCase();
  }

  function isTextEditingTarget(target) {
    if (!target) {
      return false;
    }
    var tag = (target.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || target.isContentEditable;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizePlaylistUrl(value) {
    var trimmed = (value || "").trim();
    if (!trimmed) {
      return "";
    }
    try {
      var url = new URL(trimmed, location.href);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return "";
      }
      return url.toString();
    } catch (error) {
      return "";
    }
  }

  function currentHashUrl() {
    var hash = window.location.hash.slice(1);
    try {
      return decodeURIComponent(hash);
    } catch (error) {
      return hash;
    }
  }

  function usePlaylistUrl(url) {
    var normalized = normalizePlaylistUrl(url);
    if (normalized && normalizePlaylistUrl(currentHashUrl()) !== normalized) {
      window.location.hash = normalized;
    }
  }

  function simpleHash(value) {
    var hash = 5381;
    var text = String(value || "");
    for (var i = 0; i < text.length; i++) {
      hash = (hash * 33) ^ text.charCodeAt(i);
    }
    return (hash >>> 0).toString(16);
  }

  function channelId(name, url) {
    return "ch_" + simpleHash(String(name || "") + "|" + String(url || ""));
  }

  function snapshotChannel(channel) {
    return {
      id: channel.id,
      name: channel.name,
      url: channel.url,
      logo: channel.logo || "",
      group: channel.group || "",
      tvgId: channel.tvgId || "",
      tvgName: channel.tvgName || "",
      headers: channel.headers || {},
      mime: channel.mime || "",
      licenseType: channel.licenseType || "",
      licenseKey: channel.licenseKey || ""
    };
  }

  function getCustomPlaylists() {
    var lists = loadJson(PLAYLISTS_KEY, []);
    return Array.isArray(lists) ? lists.filter(function (item) {
      return item && item.id && normalizePlaylistUrl(item.url);
    }) : [];
  }

  function saveCustomPlaylists(playlists) {
    saveJson(PLAYLISTS_KEY, playlists);
  }

  function getPlaylists() {
    return [{
      id: "local",
      name: "Yoyong Lokal",
      url: DEFAULT_PLAYLIST_URL,
      builtin: true
    }].concat(getCustomPlaylists());
  }

  function getActivePlaylist() {
    var activeId = localStorage.getItem(ACTIVE_PLAYLIST_KEY) || "local";
    var playlists = getPlaylists();
    for (var i = 0; i < playlists.length; i++) {
      if (playlists[i].id === activeId) {
        return playlists[i];
      }
    }
    return playlists[0];
  }

  function migrateOldPlaylist() {
    var oldUrl = normalizePlaylistUrl(localStorage.getItem(OLD_PLAYLIST_KEY));
    if (!oldUrl) {
      return;
    }

    var custom = getCustomPlaylists();
    var found = custom.some(function (item) {
      return normalizePlaylistUrl(item.url) === oldUrl;
    });
    if (!found) {
      custom.push({
        id: "pl_" + simpleHash(oldUrl),
        name: "Playlist Online",
        url: oldUrl
      });
      saveCustomPlaylists(custom);
    }
    localStorage.setItem(ACTIVE_PLAYLIST_KEY, "pl_" + simpleHash(oldUrl));
    localStorage.removeItem(OLD_PLAYLIST_KEY);
  }

  function applyActivePlaylist() {
    var active = getActivePlaylist();
    var current = normalizePlaylistUrl(currentHashUrl());
    if (!current || current === DEFAULT_PLAYLIST_URL || active.id !== "local") {
      usePlaylistUrl(active.url);
    }
  }

  function parseAttributes(text) {
    var attrs = {};
    String(text || "").replace(/([\w-]+)="([^"]*)"/g, function (_, key, value) {
      attrs[key.toLowerCase()] = value;
      return "";
    });
    return attrs;
  }

  function lastCommaOutsideQuotes(text) {
    var inQuotes = false;
    var pos = -1;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        pos = i;
      }
    }
    return pos;
  }

  function isStreamLine(line) {
    return /^(https?:|rtmp:|rtsp:|udp:|\/\/)/i.test(line);
  }

  function parseM3u(text) {
    var lines = String(text || "").replace(/\r/g, "").split("\n");
    var headerAttrs = lines.length ? parseAttributes(lines[0]) : {};
    var channels = [];
    var pending = null;

    function ensurePending() {
      if (!pending) {
        pending = {
          name: "Channel",
          logo: "",
          group: "Lainnya",
          tvgId: "",
          tvgName: "",
          headers: {},
          mime: "",
          licenseType: "",
          licenseKey: ""
        };
      }
      return pending;
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) {
        continue;
      }

      if (line.indexOf("#EXTINF:") === 0) {
        var raw = line.slice(8);
        var comma = lastCommaOutsideQuotes(raw);
        var meta = comma >= 0 ? raw.slice(0, comma) : raw;
        var name = comma >= 0 ? raw.slice(comma + 1).trim() : "Channel";
        var attrs = parseAttributes(meta);
        pending = {
          name: name || attrs["tvg-name"] || "Channel",
          logo: attrs["tvg-logo"] || "",
          group: attrs["group-title"] || "Lainnya",
          tvgId: attrs["tvg-id"] || "",
          tvgName: attrs["tvg-name"] || "",
          headers: {},
          mime: "",
          licenseType: "",
          licenseKey: ""
        };
        continue;
      }

      if (line.indexOf("#EXTVLCOPT:") === 0) {
        var opt = line.slice(11);
        var eq = opt.indexOf("=");
        if (eq > 0) {
          var key = opt.slice(0, eq).toLowerCase();
          var value = opt.slice(eq + 1);
          var item = ensurePending();
          if (key === "http-user-agent") {
            item.headers["User-Agent"] = value;
          } else if (key === "http-referrer" || key === "http-referer") {
            item.headers.Referer = value;
          } else if (key === "http-origin") {
            item.headers.Origin = value;
          }
        }
        continue;
      }

      if (line.indexOf("#KODIPROP:") === 0) {
        var prop = line.slice(10);
        var propEq = prop.indexOf("=");
        if (propEq > 0) {
          var propKey = prop.slice(0, propEq).toLowerCase();
          var propValue = prop.slice(propEq + 1);
          var propItem = ensurePending();
          if (propKey.indexOf("license_type") >= 0) {
            propItem.licenseType = propValue;
          } else if (propKey.indexOf("license_key") >= 0) {
            propItem.licenseKey = propValue;
          } else if (propKey === "mimetype") {
            propItem.mime = propValue;
          } else if (propKey.indexOf("stream_headers") >= 0) {
            propValue.split("&").forEach(function (part) {
              var p = part.split("=");
              if (p.length >= 2) {
                propItem.headers[p[0]] = decodeURIComponent(p.slice(1).join("="));
              }
            });
          }
        }
        continue;
      }

      if (line.charAt(0) === "#") {
        continue;
      }

      if (!isStreamLine(line)) {
        continue;
      }

      var channel = ensurePending();
      channel.url = line.indexOf("//") === 0 ? "https:" + line : line;
      channel.id = channelId(channel.name, channel.url);
      channels.push(channel);
      pending = null;
    }

    return {
      channels: channels,
      epgUrl: normalizePlaylistUrl(headerAttrs["x-tvg-url"]) || DEFAULT_EPG_URL
    };
  }

  function parseXmltvDate(value) {
    var match = String(value || "").match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
    if (!match) {
      return null;
    }
    var utc = Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6])
    );
    if (match[7]) {
      var sign = match[7].charAt(0) === "-" ? -1 : 1;
      var hours = Number(match[7].slice(1, 3));
      var minutes = Number(match[7].slice(3, 5));
      utc -= sign * (hours * 60 + minutes) * 60000;
    }
    return new Date(utc);
  }

  function parseEpg(text) {
    var output = {};
    try {
      var doc = new DOMParser().parseFromString(text, "text/xml");
      var programs = doc.querySelectorAll("programme");
      var now = Date.now();
      var minTime = now - 6 * 60 * 60 * 1000;
      var maxTime = now + 30 * 60 * 60 * 1000;

      programs.forEach(function (program) {
        var channel = program.getAttribute("channel") || "";
        var start = parseXmltvDate(program.getAttribute("start"));
        var stop = parseXmltvDate(program.getAttribute("stop"));
        if (!channel || !start || !stop) {
          return;
        }
        if (stop.getTime() < minTime || start.getTime() > maxTime) {
          return;
        }
        var titleNode = program.querySelector("title");
        var descNode = program.querySelector("desc");
        if (!output[channel]) {
          output[channel] = [];
        }
        output[channel].push({
          start: start,
          stop: stop,
          title: titleNode ? titleNode.textContent.trim() : "Program",
          desc: descNode ? descNode.textContent.trim() : ""
        });
      });

      Object.keys(output).forEach(function (key) {
        output[key].sort(function (a, b) {
          return a.start - b.start;
        });
      });
    } catch (error) {}
    return output;
  }

  function formatTime(date) {
    if (!date) {
      return "";
    }
    return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  function getProgramsForChannel(channel) {
    if (!channel) {
      return [];
    }
    return state.epgByChannel[channel.tvgId] ||
      state.epgByChannel[channel.tvgName] ||
      state.epgByChannel[channel.name] ||
      [];
  }

  function getNowNext(channel) {
    var minute = Math.floor(Date.now() / 60000);
    if (state.nowNextCacheMinute !== minute) {
      state.nowNextCacheMinute = minute;
      state.nowNextCache = {};
    }
    var cacheKey = channel && channel.id ? channel.id : "";
    if (cacheKey && state.nowNextCache[cacheKey]) {
      return state.nowNextCache[cacheKey];
    }
    var programs = getProgramsForChannel(channel);
    var now = Date.now();
    var current = null;
    var next = null;
    for (var i = 0; i < programs.length; i++) {
      var item = programs[i];
      if (!current && item.start.getTime() <= now && item.stop.getTime() > now) {
        current = item;
      } else if (item.start.getTime() > now) {
        next = item;
        break;
      }
    }
    var result = { current: current, next: next };
    if (cacheKey) {
      state.nowNextCache[cacheKey] = result;
    }
    return result;
  }

  function loadState() {
    state.favorites = loadJson(FAVORITES_KEY, {});
    state.recents = loadJson(RECENTS_KEY, []);
    if (!Array.isArray(state.recents)) {
      state.recents = [];
    }
    state.settings = Object.assign(state.settings, loadJson(SETTINGS_KEY, {}));
  }

  function showToast(message) {
    var oldToast = document.querySelector(".ym-toast");
    if (oldToast) {
      oldToast.remove();
    }

    var toast = document.createElement("div");
    toast.className = "ym-toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(function () {
      toast.classList.add("show");
    }, 10);
    setTimeout(function () {
      toast.classList.remove("show");
      setTimeout(function () {
        toast.remove();
      }, 260);
    }, 2200);
  }

  function removeSplash(node) {
    node.classList.add("hide");
    setTimeout(function () {
      node.remove();
    }, 420);
  }

  function getPlayer() {
    try {
      if (window.jwplayer) {
        return window.jwplayer("player");
      }
    } catch (error) {}
    return null;
  }

  function applyChannelHeaders(channel) {
    if (!window.AndroidBridge || !window.AndroidBridge.setRequestHeaders) {
      return;
    }
    var headers = [];
    Object.keys(channel.headers || {}).forEach(function (key) {
      if (channel.headers[key]) {
        headers.push({ header: key, value: channel.headers[key] });
      }
    });
    try {
      window.AndroidBridge.setRequestHeaders(JSON.stringify(headers));
    } catch (error) {}
  }

  function findChannelById(id) {
    return state.channelsById[id] ||
      state.favorites[id] ||
      state.recents.filter(function (item) { return item.id === id; })[0] ||
      null;
  }

  function findChannelByUrl(url) {
    return state.channelsByUrl[url] || null;
  }

  function makeChannelFromPlayerItem(item) {
    if (!item) {
      return null;
    }
    var file = item.file || (item.sources && item.sources[0] && item.sources[0].file) || "";
    if (!file) {
      return null;
    }
    return findChannelByUrl(file) || {
      id: channelId(item.title || "Channel", file),
      name: item.title || "Channel",
      url: file,
      logo: item.image || "",
      group: "Player",
      headers: {}
    };
  }

  function updateToolbar() {
    var star = document.querySelector("[data-action='toggle-current-favorite']");
    if (!star) {
      return;
    }
    var channel = state.currentChannel;
    var favorite = channel && state.favorites[channel.id];
    star.classList.toggle("active", !!favorite);
    star.title = favorite ? "Hapus Favorit" : "Tambah Favorit";
  }

  function saveRecent(channel) {
    if (!channel || !channel.url) {
      return;
    }
    var snap = snapshotChannel(channel);
    state.recents = state.recents.filter(function (item) {
      return item.id !== snap.id && item.url !== snap.url;
    });
    state.recents.unshift(snap);
    state.recents = state.recents.slice(0, 30);
    saveJson(RECENTS_KEY, state.recents);
    updateToolbar();
  }

  function setCurrentChannel(channel) {
    if (!channel) {
      return;
    }
    state.currentChannel = channel;
    saveRecent(channel);
    updateToolbar();
  }

  function getCurrentChannel() {
    if (state.currentChannel) {
      return state.currentChannel;
    }
    var player = getPlayer();
    if (!player || !player.getPlaylistItem) {
      return null;
    }
    try {
      return makeChannelFromPlayerItem(player.getPlaylistItem());
    } catch (error) {
      return null;
    }
  }

  function isAdultChannel(channel) {
    var text = normalizeText((channel.name || "") + " " + (channel.group || ""));
    return /adult|dewasa|xxx|18\+|porn|bokep|semi|erotic/.test(text);
  }

  function prepareChannel(channel) {
    channel.searchText = normalizeText(
      (channel.name || "") + " " +
      (channel.group || "") + " " +
      (channel.tvgName || "") + " " +
      (channel.tvgId || "")
    );
    channel.isAdult = isAdultChannel(channel);
    return channel;
  }

  function buildGroupStats(channels) {
    var counts = {};
    channels.forEach(function (channel) {
      var group = channel.group || "Lainnya";
      counts[group] = (counts[group] || 0) + 1;
    });
    return Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a];
    }).map(function (group) {
      return { name: group, count: counts[group] };
    });
  }

  function channelNeedsPin(channel) {
    if (!channel) {
      return false;
    }
    if (!localStorage.getItem(PIN_HASH_KEY)) {
      return false;
    }
    return state.settings.lockAdult && isAdultChannel(channel) && !state.parentalUnlocked;
  }

  function hashPin(pin) {
    var value = String(pin || "");
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then(function (buffer) {
        return Array.prototype.map.call(new Uint8Array(buffer), function (byte) {
          return ("00" + byte.toString(16)).slice(-2);
        }).join("");
      });
    }
    return Promise.resolve("fallback_" + simpleHash(value));
  }

  function verifyPin(pin) {
    var saved = localStorage.getItem(PIN_HASH_KEY);
    if (!saved) {
      return Promise.resolve(true);
    }
    return hashPin(pin).then(function (hash) {
      return hash === saved;
    });
  }

  function showPinModal(required, callback) {
    var modal = document.getElementById("ym-pin-modal");
    var input = document.getElementById("ym-pin-input");
    var error = document.getElementById("ym-pin-error");
    state.pinCallback = callback;
    modal.dataset.required = required ? "1" : "0";
    error.textContent = "";
    input.value = "";
    modal.classList.add("show");
    setTimeout(function () {
      input.focus();
    }, 80);
  }

  function closePinModal() {
    var modal = document.getElementById("ym-pin-modal");
    modal.classList.remove("show");
    state.pinCallback = null;
  }

  function ensureUnlocked(channel, callback) {
    if (!channelNeedsPin(channel)) {
      callback();
      return;
    }
    showPinModal(false, function () {
      state.parentalUnlocked = true;
      callback();
    });
  }

  function playChannel(channel) {
    if (!channel || !channel.url) {
      showToast("Channel tidak valid");
      return;
    }
    ensureUnlocked(channel, function () {
      applyChannelHeaders(channel);
      var player = getPlayer();
      if (!player || !player.load) {
        showToast("Player belum siap");
        return;
      }
      var source = { file: channel.url, default: true };
      if (channel.mime) {
        source.type = channel.mime;
      }
      var item = {
        title: channel.name,
        image: channel.logo || undefined,
        mediaid: channel.id,
        file: channel.url,
        sources: [source]
      };
      try {
        player.load([item]);
        player.play(true);
        setCurrentChannel(channel);
        closeDashboard();
      } catch (error) {
        showToast("Gagal memutar channel");
      }
    });
  }

  function openExternal(channel, preferredPackage) {
    if (!channel || !channel.url) {
      showToast("Pilih channel dulu");
      return;
    }
    ensureUnlocked(channel, function () {
      if (!window.AndroidBridge || !window.AndroidBridge.openExternalPlayer) {
        showToast("External player belum tersedia");
        return;
      }
      applyChannelHeaders(channel);
      try {
        var result = window.AndroidBridge.openExternalPlayer(
          channel.url,
          channel.name || "Yoyong Masamba TV",
          preferredPackage || ""
        );
        if (result !== "OK") {
          showToast("Tidak bisa membuka external player");
        }
      } catch (error) {
        showToast("Tidak bisa membuka external player");
      }
    });
  }

  function toggleFavorite(channel) {
    if (!channel || !channel.url) {
      showToast("Pilih channel dulu");
      return;
    }
    if (state.favorites[channel.id]) {
      delete state.favorites[channel.id];
      showToast("Dihapus dari favorit");
    } else {
      state.favorites[channel.id] = snapshotChannel(channel);
      showToast("Masuk favorit");
    }
    saveJson(FAVORITES_KEY, state.favorites);
    updateToolbar();
    renderDashboard();
  }

  function loadPlaylist() {
    var active = getActivePlaylist();
    state.playlistStatus = "Memuat " + active.name + "...";
    renderDashboard();
    fetch(active.url, { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        return response.text();
      })
      .then(function (text) {
        var parsed = parseM3u(text);
        state.channels = parsed.channels;
        state.channelsById = {};
        state.channelsByUrl = {};
        state.channels.forEach(function (channel) {
          prepareChannel(channel);
          state.channelsById[channel.id] = channel;
          state.channelsByUrl[channel.url] = channel;
        });
        state.groupStats = buildGroupStats(state.channels);
        state.epgUrl = parsed.epgUrl || DEFAULT_EPG_URL;
        state.epgByChannel = {};
        state.epgLoaded = false;
        state.epgLoading = false;
        state.epgStatus = "EPG siap dimuat";
        state.nowNextCache = {};
        state.nowNextCacheMinute = -1;
        state.playlistStatus = state.channels.length + " channel";
        renderDashboard();
        if (state.dashboardTab === "epg") {
          ensureEpgLoaded();
        }
      })
      .catch(function () {
        state.channels = [];
        state.channelsById = {};
        state.channelsByUrl = {};
        state.groupStats = [];
        state.epgByChannel = {};
        state.epgLoaded = false;
        state.epgLoading = false;
        state.playlistStatus = "Playlist gagal dimuat";
        renderDashboard();
      });
  }

  function ensureEpgLoaded() {
    if (state.epgLoaded || state.epgLoading) {
      return;
    }
    loadEpg(state.epgUrl || DEFAULT_EPG_URL);
  }

  function loadEpg(epgUrl) {
    state.epgStatus = "Memuat EPG...";
    state.epgLoading = true;
    fetch(normalizePlaylistUrl(epgUrl) || DEFAULT_EPG_URL, { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        return response.text();
      })
      .then(function (text) {
        state.epgByChannel = parseEpg(text);
        var count = Object.keys(state.epgByChannel).length;
        state.epgStatus = count ? count + " channel EPG" : "EPG kosong";
        state.epgLoaded = true;
        state.epgLoading = false;
        state.nowNextCache = {};
        state.nowNextCacheMinute = -1;
        renderDashboard();
      })
      .catch(function () {
        state.epgByChannel = {};
        state.epgStatus = "EPG gagal dimuat";
        state.epgLoaded = false;
        state.epgLoading = false;
        renderDashboard();
      });
  }

  function filteredChannels() {
    var query = normalizeText(state.search).trim();
    return state.channels.filter(function (channel) {
      if (state.group !== "all" && channel.group !== state.group) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (channel.searchText || normalizeText(channel.name + " " + channel.group + " " + channel.tvgName)).indexOf(query) >= 0;
    });
  }

  function groupsHtml() {
    var html = '<button class="ym-chip ' + (state.group === "all" ? "active" : "") + '" data-action="set-group" data-group="all">Semua</button>';
    state.groupStats.slice(0, 36).forEach(function (item) {
      var group = item.name;
      html += '<button class="ym-chip ' + (state.group === group ? "active" : "") + '" data-action="set-group" data-group="' + escapeHtml(group) + '">' +
        escapeHtml(group) + '<span>' + item.count + '</span></button>';
    });
    return html;
  }

  function channelRowsHtml(channels, emptyText) {
    if (!channels.length) {
      return '<div class="ym-empty">' + escapeHtml(emptyText || "Kosong") + '</div>';
    }
    var visible = channels.slice(0, MAX_VISIBLE_CHANNELS);
    var html = "";
    var pinEnabled = !!localStorage.getItem(PIN_HASH_KEY);
    var showPrograms = state.epgLoaded && !state.epgLoading;
    visible.forEach(function (channel) {
      var programText = "";
      if (showPrograms) {
        var epg = getNowNext(channel);
        var current = epg.current ? epg.current.title : "Tidak ada jadwal";
        var time = epg.current ? formatTime(epg.current.start) + " - " + formatTime(epg.current.stop) : "";
        programText = time ? time + "  " + current : current;
      }
      var favorite = !!state.favorites[channel.id];
      var adult = typeof channel.isAdult === "boolean" ? channel.isAdult : isAdultChannel(channel);
      var locked = pinEnabled && state.settings.lockAdult && adult;
      html += '<div class="ym-channel-row">' +
        '<button class="ym-channel-main" data-action="play-channel" data-id="' + escapeHtml(channel.id) + '">' +
        '<span class="ym-logo">' + (channel.logo ? '<img loading="lazy" decoding="async" src="' + escapeHtml(channel.logo) + '" alt="">' : '<i class="fas fa-tv"></i>') + '</span>' +
        '<span class="ym-channel-text"><strong>' + escapeHtml(channel.name) + '</strong><small>' + escapeHtml(channel.group || "Lainnya") + '</small>' + (programText ? '<em>' + escapeHtml(programText) + '</em>' : '') + '</span>' +
        (locked ? '<span class="ym-lock"><i class="fas fa-lock"></i></span>' : '') +
        '</button>' +
        '<button class="ym-icon-btn ' + (favorite ? "active" : "") + '" title="Favorit" data-action="toggle-favorite" data-id="' + escapeHtml(channel.id) + '"><i class="fas fa-star"></i></button>' +
        '<button class="ym-icon-btn" title="External Player" data-action="external-channel" data-id="' + escapeHtml(channel.id) + '"><i class="fas fa-arrow-up-right-from-square"></i></button>' +
        '</div>';
    });
    if (channels.length > visible.length) {
      html += '<div class="ym-empty">' + (channels.length - visible.length) + ' channel lain. Pakai pencarian.</div>';
    }
    return html;
  }

  function renderLiveTab() {
    var channels = filteredChannels();
    return '<section class="ym-tools">' +
      '<div><strong>' + escapeHtml(getActivePlaylist().name) + '</strong><small>' + escapeHtml(state.playlistStatus) + '</small></div>' +
      '<input id="ym-channel-search" type="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" value="' + escapeHtml(state.search) + '" placeholder="Cari channel">' +
      '</section>' +
      '<section class="ym-chip-row">' + groupsHtml() + '</section>' +
      '<section class="ym-list">' + channelRowsHtml(channels, "Channel tidak ditemukan") + '</section>';
  }

  function renderEpgTab() {
    var html = '<section class="ym-tools"><div><strong>EPG</strong><small>' + escapeHtml(state.epgStatus) + '</small></div>' +
      '<input id="ym-channel-search" type="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" value="' + escapeHtml(state.search) + '" placeholder="Cari EPG"></section>';

    if (state.epgLoading) {
      return html + '<div class="ym-empty">Memuat jadwal...</div>';
    }
    if (!state.epgLoaded) {
      return html + '<div class="ym-empty">EPG belum dimuat</div>';
    }

    var channels = filteredChannels();
    var rows = channels.map(function (channel) {
      var epg = getNowNext(channel);
      return { channel: channel, current: epg.current, next: epg.next };
    }).filter(function (item) {
      return item.current || item.next;
    }).slice(0, 180);

    if (!rows.length) {
      return html + '<div class="ym-empty">Belum ada jadwal yang cocok</div>';
    }

    html += '<section class="ym-epg-list">';
    rows.forEach(function (item) {
      html += '<div class="ym-epg-card">' +
        '<button class="ym-epg-channel" data-action="play-channel" data-id="' + escapeHtml(item.channel.id) + '">' + escapeHtml(item.channel.name) + '</button>' +
        '<div class="ym-epg-program">' +
        (item.current ? '<strong>Sekarang</strong><span>' + escapeHtml(formatTime(item.current.start) + " - " + formatTime(item.current.stop)) + '</span><p>' + escapeHtml(item.current.title) + '</p>' : '<strong>Sekarang</strong><p>Tidak ada jadwal</p>') +
        '</div>' +
        '<div class="ym-epg-program muted">' +
        (item.next ? '<strong>Berikutnya</strong><span>' + escapeHtml(formatTime(item.next.start)) + '</span><p>' + escapeHtml(item.next.title) + '</p>' : '<strong>Berikutnya</strong><p>-</p>') +
        '</div>' +
        '</div>';
    });
    html += '</section>';
    return html;
  }

  function renderFavoritesTab() {
    var channels = Object.keys(state.favorites).map(function (key) {
      return state.favorites[key];
    });
    return '<section class="ym-tools"><div><strong>Favorit</strong><small>' + channels.length + ' channel</small></div></section>' +
      '<section class="ym-list">' + channelRowsHtml(channels, "Belum ada favorit") + '</section>';
  }

  function renderRecentTab() {
    return '<section class="ym-tools"><div><strong>Terakhir Ditonton</strong><small>' + state.recents.length + ' channel</small></div></section>' +
      '<section class="ym-list">' + channelRowsHtml(state.recents, "Belum ada riwayat") + '</section>';
  }

  function renderPlaylistsTab() {
    var playlists = getPlaylists();
    var active = getActivePlaylist();
    var html = '<section class="ym-tools"><div><strong>Playlist</strong><small>Aktif: ' + escapeHtml(active.name) + '</small></div></section>' +
      '<section class="ym-formline">' +
      '<input id="ym-playlist-name" type="text" placeholder="Nama playlist">' +
      '<input id="ym-playlist-url" type="url" inputmode="url" placeholder="https://.../playlist.m3u">' +
      '<button data-action="add-playlist"><i class="fas fa-plus"></i><span>Tambah</span></button>' +
      '</section><section class="ym-playlist-list">';

    playlists.forEach(function (playlist) {
      html += '<div class="ym-playlist-row ' + (playlist.id === active.id ? "active" : "") + '">' +
        '<div><strong>' + escapeHtml(playlist.name) + '</strong><small>' + escapeHtml(playlist.url) + '</small></div>' +
        '<button class="ym-icon-btn" data-action="use-playlist" data-id="' + escapeHtml(playlist.id) + '" title="Pakai"><i class="fas fa-play"></i></button>' +
        (playlist.builtin ? "" : '<button class="ym-icon-btn" data-action="delete-playlist" data-id="' + escapeHtml(playlist.id) + '" title="Hapus"><i class="fas fa-trash"></i></button>') +
        '</div>';
    });
    html += '</section>';
    return html;
  }

  function renderSettingsTab() {
    var hasPin = !!localStorage.getItem(PIN_HASH_KEY);
    return '<section class="ym-settings">' +
      '<div class="ym-setting-row"><div><strong>PIN Parental</strong><small>' + (hasPin ? "Aktif" : "Belum aktif") + '</small></div><input id="ym-new-pin" type="password" maxlength="8" inputmode="numeric" placeholder="PIN baru"></div>' +
      '<div class="ym-actions"><button data-action="save-pin"><i class="fas fa-lock"></i><span>Simpan PIN</span></button><button data-action="clear-pin"><i class="fas fa-lock-open"></i><span>Hapus PIN</span></button></div>' +
      '<label class="ym-toggle"><input id="ym-lock-adult" type="checkbox" ' + (state.settings.lockAdult ? "checked" : "") + '><span>Kunci channel dewasa</span></label>' +
      '<label class="ym-toggle"><input id="ym-lock-app" type="checkbox" ' + (state.settings.lockApp ? "checked" : "") + '><span>Kunci saat aplikasi dibuka</span></label>' +
      '<div class="ym-actions"><button data-action="save-settings"><i class="fas fa-floppy-disk"></i><span>Simpan</span></button><button data-action="reload-data"><i class="fas fa-rotate"></i><span>Muat Ulang</span></button></div>' +
      '<div class="ym-player-picks"><button data-action="external-current" data-package="' + EXTERNAL_PACKAGES.vlc + '"><i class="fas fa-play"></i><span>VLC</span></button><button data-action="external-current" data-package="' + EXTERNAL_PACKAGES.mx + '"><i class="fas fa-play"></i><span>MX</span></button><button data-action="external-current"><i class="fas fa-arrow-up-right-from-square"></i><span>Pilih Player</span></button></div>' +
      '</section>';
  }

  function renderDashboard() {
    var dashboard = document.getElementById("ym-dashboard");
    if (dashboard && !dashboard.classList.contains("show")) {
      return;
    }
    var content = document.getElementById("ym-dashboard-content");
    if (!content) {
      return;
    }
    document.querySelectorAll(".ym-tab").forEach(function (tab) {
      tab.classList.toggle("active", tab.dataset.tab === state.dashboardTab);
    });

    if (state.dashboardTab === "epg") {
      content.innerHTML = renderEpgTab();
    } else if (state.dashboardTab === "favorites") {
      content.innerHTML = renderFavoritesTab();
    } else if (state.dashboardTab === "recent") {
      content.innerHTML = renderRecentTab();
    } else if (state.dashboardTab === "playlists") {
      content.innerHTML = renderPlaylistsTab();
    } else if (state.dashboardTab === "settings") {
      content.innerHTML = renderSettingsTab();
    } else {
      content.innerHTML = renderLiveTab();
    }
  }

  function buildDashboard() {
    var dashboard = document.createElement("div");
    dashboard.id = "ym-dashboard";
    dashboard.innerHTML =
      '<div class="ym-dashboard-shell">' +
      '<header class="ym-dashboard-head">' +
      '<div class="ym-brand"><img src="/android/brand.svg" alt=""><div><strong>Yoyong Masamba TV</strong><small>IPTV Dashboard</small></div></div>' +
      '<button class="ym-close" data-action="close-dashboard" title="Tutup"><i class="fas fa-xmark"></i></button>' +
      '</header>' +
      '<nav class="ym-tabs">' +
      '<button class="ym-tab active" data-action="open-tab" data-tab="live"><i class="fas fa-tv"></i><span>Live TV</span></button>' +
      '<button class="ym-tab" data-action="open-tab" data-tab="epg"><i class="fas fa-calendar-days"></i><span>EPG</span></button>' +
      '<button class="ym-tab" data-action="open-tab" data-tab="favorites"><i class="fas fa-star"></i><span>Favorit</span></button>' +
      '<button class="ym-tab" data-action="open-tab" data-tab="recent"><i class="fas fa-clock-rotate-left"></i><span>Recent</span></button>' +
      '<button class="ym-tab" data-action="open-tab" data-tab="playlists"><i class="fas fa-list"></i><span>Playlist</span></button>' +
      '<button class="ym-tab" data-action="open-tab" data-tab="settings"><i class="fas fa-gear"></i><span>Settings</span></button>' +
      '</nav>' +
      '<main id="ym-dashboard-content"></main>' +
      '</div>';
    document.body.appendChild(dashboard);

    var pin = document.createElement("div");
    pin.id = "ym-pin-modal";
    pin.innerHTML =
      '<div class="ym-pin-box">' +
      '<strong>PIN</strong>' +
      '<input id="ym-pin-input" type="password" maxlength="8" inputmode="numeric" placeholder="Masukkan PIN">' +
      '<div id="ym-pin-error"></div>' +
      '<div class="ym-actions"><button data-action="pin-submit"><i class="fas fa-check"></i><span>OK</span></button><button data-action="pin-cancel"><i class="fas fa-xmark"></i><span>Batal</span></button></div>' +
      '</div>';
    document.body.appendChild(pin);
  }

  function openDashboard(tab) {
    if (tab) {
      state.dashboardTab = tab;
    }
    document.getElementById("ym-dashboard").classList.add("show");
    if (state.dashboardTab === "epg") {
      ensureEpgLoaded();
    }
    renderDashboard();
    setTimeout(function () {
      var target = document.querySelector("#ym-dashboard .ym-tab.active") || document.querySelector("#ym-dashboard button");
      if (target) {
        target.focus();
      }
    }, 80);
  }

  function closeDashboard() {
    var dashboard = document.getElementById("ym-dashboard");
    if (dashboard) {
      dashboard.classList.remove("show");
    }
  }

  function attachToolbar() {
    var bar = document.createElement("div");
    bar.id = "ym-tvbar";
    bar.innerHTML =
      '<button data-action="open-dashboard" title="Dashboard"><i class="fas fa-grid-2"></i><span>Menu</span></button>' +
      '<button data-action="toggle-current-favorite" title="Favorit"><i class="fas fa-star"></i></button>' +
      '<button data-action="external-current" title="External Player"><i class="fas fa-arrow-up-right-from-square"></i></button>';
    document.body.appendChild(bar);
  }

  function handleClick(event) {
    var target = event.target.closest("[data-action]");
    if (!target) {
      return;
    }
    var action = target.dataset.action;
    var id = target.dataset.id;

    if (action === "open-dashboard") {
      openDashboard("live");
    } else if (action === "close-dashboard") {
      closeDashboard();
    } else if (action === "open-tab") {
      state.dashboardTab = target.dataset.tab || "live";
      if (state.dashboardTab === "epg") {
        ensureEpgLoaded();
      }
      renderDashboard();
    } else if (action === "set-group") {
      state.group = target.dataset.group || "all";
      renderDashboard();
    } else if (action === "play-channel") {
      playChannel(findChannelById(id));
    } else if (action === "toggle-favorite") {
      toggleFavorite(findChannelById(id));
    } else if (action === "external-channel") {
      openExternal(findChannelById(id), "");
    } else if (action === "toggle-current-favorite") {
      toggleFavorite(getCurrentChannel());
    } else if (action === "external-current") {
      openExternal(getCurrentChannel(), target.dataset.package || "");
    } else if (action === "add-playlist") {
      addPlaylist();
    } else if (action === "use-playlist") {
      usePlaylist(id);
    } else if (action === "delete-playlist") {
      deletePlaylist(id);
    } else if (action === "save-pin") {
      savePin();
    } else if (action === "clear-pin") {
      localStorage.removeItem(PIN_HASH_KEY);
      state.parentalUnlocked = false;
      showToast("PIN dihapus");
      renderDashboard();
    } else if (action === "save-settings") {
      saveSettingsFromUi();
    } else if (action === "reload-data") {
      loadPlaylist();
    } else if (action === "pin-submit") {
      submitPin();
    } else if (action === "pin-cancel") {
      var modal = document.getElementById("ym-pin-modal");
      if (modal.dataset.required === "1") {
        return;
      }
      closePinModal();
    }
  }

  function handleInput(event) {
    if (event.target.id === "ym-channel-search") {
      state.search = event.target.value;
      clearTimeout(searchRenderTimer);
      searchRenderTimer = setTimeout(function () {
        searchRenderTimer = 0;
        renderDashboard();
        var input = document.getElementById("ym-channel-search");
        if (input) {
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }
      }, SEARCH_RENDER_DELAY);
    }
  }

  function addPlaylist() {
    var nameInput = document.getElementById("ym-playlist-name");
    var urlInput = document.getElementById("ym-playlist-url");
    var url = normalizePlaylistUrl(urlInput && urlInput.value);
    if (!url) {
      showToast("URL M3U tidak valid");
      return;
    }
    var name = (nameInput && nameInput.value.trim()) || "Playlist " + (getCustomPlaylists().length + 1);
    var custom = getCustomPlaylists();
    var id = "pl_" + simpleHash(name + "|" + url + "|" + Date.now());
    custom.push({ id: id, name: name, url: url });
    saveCustomPlaylists(custom);
    localStorage.setItem(ACTIVE_PLAYLIST_KEY, id);
    showToast("Playlist ditambahkan");
    setTimeout(function () {
      usePlaylistUrl(url);
      window.location.reload();
    }, 250);
  }

  function usePlaylist(id) {
    var playlists = getPlaylists();
    var playlist = playlists.filter(function (item) {
      return item.id === id;
    })[0];
    if (!playlist) {
      return;
    }
    localStorage.setItem(ACTIVE_PLAYLIST_KEY, playlist.id);
    showToast("Playlist aktif: " + playlist.name);
    setTimeout(function () {
      usePlaylistUrl(playlist.url);
      window.location.reload();
    }, 250);
  }

  function deletePlaylist(id) {
    var custom = getCustomPlaylists().filter(function (item) {
      return item.id !== id;
    });
    saveCustomPlaylists(custom);
    if (localStorage.getItem(ACTIVE_PLAYLIST_KEY) === id) {
      localStorage.setItem(ACTIVE_PLAYLIST_KEY, "local");
    }
    showToast("Playlist dihapus");
    renderDashboard();
  }

  function saveSettingsFromUi() {
    state.settings.lockAdult = !!(document.getElementById("ym-lock-adult") || {}).checked;
    state.settings.lockApp = !!(document.getElementById("ym-lock-app") || {}).checked;
    saveJson(SETTINGS_KEY, state.settings);
    showToast("Settings disimpan");
    renderDashboard();
  }

  function savePin() {
    var input = document.getElementById("ym-new-pin");
    var pin = input ? input.value.trim() : "";
    if (!/^\d{4,8}$/.test(pin)) {
      showToast("PIN harus 4-8 angka");
      return;
    }
    hashPin(pin).then(function (hash) {
      localStorage.setItem(PIN_HASH_KEY, hash);
      state.parentalUnlocked = true;
      if (input) {
        input.value = "";
      }
      showToast("PIN disimpan");
      renderDashboard();
    });
  }

  function submitPin() {
    var input = document.getElementById("ym-pin-input");
    var error = document.getElementById("ym-pin-error");
    verifyPin(input.value).then(function (ok) {
      if (!ok) {
        error.textContent = "PIN salah";
        input.value = "";
        input.focus();
        return;
      }
      var callback = state.pinCallback;
      closePinModal();
      if (callback) {
        callback();
      }
    });
  }

  function waitForPlayer() {
    var attempts = 0;
    var timer = setInterval(function () {
      attempts += 1;
      var player = getPlayer();
      if (!player || !player.on) {
        if (attempts > 80) {
          clearInterval(timer);
        }
        return;
      }
      clearInterval(timer);
      try {
        player.on("playlistItem", function (event) {
          var item = event.item || player.getPlaylistItem();
          var channel = makeChannelFromPlayerItem(item);
          if (channel) {
            setCurrentChannel(channel);
          }
        });
        player.on("play", function () {
          var channel = getCurrentChannel();
          if (channel) {
            setCurrentChannel(channel);
          }
        });
      } catch (error) {}
    }, 250);
  }

  function handleKeyboard(event) {
    if (isTextEditingTarget(event.target)) {
      return;
    }
    var dashboard = document.getElementById("ym-dashboard");
    var dashboardOpen = dashboard && dashboard.classList.contains("show");
    if (event.key === "Escape" || event.key === "Backspace") {
      if (dashboardOpen) {
        closeDashboard();
        event.preventDefault();
      }
    }
    if ((event.key === "m" || event.key === "M") && !dashboardOpen) {
      openDashboard("live");
    }
  }

  function init() {
    loadState();

    var splash = document.createElement("div");
    splash.id = "ym-splash";
    splash.innerHTML = '<img src="/android/brand.svg" alt="Yoyong Masamba TV">';
    document.body.appendChild(splash);
    setTimeout(function () {
      removeSplash(splash);
    }, 1400);

    attachToolbar();
    buildDashboard();
    document.addEventListener("click", handleClick);
    document.addEventListener("input", handleInput);
    document.addEventListener("keydown", handleKeyboard);

    loadPlaylist();
    waitForPlayer();

    if (state.settings.lockApp && localStorage.getItem(PIN_HASH_KEY)) {
      showPinModal(true, function () {
        state.parentalUnlocked = true;
      });
    }
  }

  migrateOldPlaylist();
  applyActivePlaylist();

  window.addEventListener("DOMContentLoaded", init);
})();
