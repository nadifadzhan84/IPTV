(() => {
  "use strict";

  const FAVORITES_KEY = "masambaIptvFavorites";
  const HISTORY_KEY = "masambaIptvHistory";
  const MAX_HISTORY = 40;

  const state = {
    favorites: {},
    history: [],
    mode: "all",
    playlistKey: "",
    saveTimer: 0,
    refreshTimer: 0,
  };

  const hasChromeStorage = () =>
    typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

  const i18n = (key, fallback) => {
    try {
      return chrome.i18n.getMessage(key) || fallback;
    } catch (error) {
      return fallback;
    }
  };

  const storageGet = (keys) =>
    new Promise((resolve) => {
      if (!hasChromeStorage()) return resolve({});
      chrome.storage.local.get(keys, (result) => resolve(result || {}));
    });

  const storageSet = (payload) =>
    new Promise((resolve) => {
      if (!hasChromeStorage()) return resolve();
      chrome.storage.local.set(payload, resolve);
    });

  const normalize = (value) =>
    String(value || "")
      .replace(/\s+/g, " ")
      .trim();

  const getPlaylistKey = () => {
    const raw = location.hash ? location.hash.slice(1) : location.href;
    try {
      const url = new URL(raw);
      url.hash = "";
      return url.href.slice(0, 700);
    } catch (error) {
      return raw.slice(0, 700);
    }
  };

  const getChannelName = (channel) =>
    normalize((channel.querySelector(".ch-name") || {}).textContent) ||
    `Channel ${channel.dataset.id || ""}`.trim();

  const getChannelGroup = (channel) => {
    let node = channel.previousElementSibling;
    while (node) {
      if (node.classList.contains("group")) return normalize(node.textContent);
      if (node.classList.contains("channel")) return "";
      node = node.previousElementSibling;
    }
    return "";
  };

  const getChannelRecord = (channel) => {
    const id = normalize(channel.dataset.id);
    const name = getChannelName(channel);
    const logoNode = channel.querySelector(".logo img");
    const logo = logoNode ? logoNode.src : "";
    const group = getChannelGroup(channel);
    const key = `${id}|${name.toLowerCase()}`;
    return {
      playlistKey: state.playlistKey,
      key,
      id,
      name,
      logo,
      group,
      savedAt: Date.now(),
    };
  };

  const currentFavorites = () => {
    if (!state.favorites[state.playlistKey]) state.favorites[state.playlistKey] = {};
    return state.favorites[state.playlistKey];
  };

  const currentHistoryKeys = () =>
    new Set(
      state.history
        .filter((item) => item.playlistKey === state.playlistKey)
        .map((item) => item.key),
    );

  const scheduleSave = () => {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      storageSet({
        [FAVORITES_KEY]: state.favorites,
        [HISTORY_KEY]: state.history,
      });
    }, 120);
  };

  const scheduleRefresh = () => {
    clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(refreshUi, 80);
  };

  const setMode = (mode) => {
    state.mode = state.mode === mode && mode !== "all" ? "all" : mode;
    refreshUi();
  };

  const createToolButton = (mode, icon, label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "masamba-smart-filter";
    button.dataset.smartMode = mode;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = `<i class="fas ${icon}" aria-hidden="true"></i><span class="masamba-smart-count"></span>`;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      setMode(mode);
    });
    return button;
  };

  const ensureToolbar = () => {
    const playlist = document.querySelector("#playlist");
    const actionBar = playlist ? playlist.querySelector(".action-bar") : null;
    if (!playlist || !actionBar) return;

    if (!playlist.querySelector(".masamba-smart-tools")) {
      const tools = document.createElement("div");
      tools.className = "masamba-smart-tools";
      tools.append(
        createToolButton("favorites", "fa-star", i18n("iptv_filter_favorites", "Tampilkan favorit")),
        createToolButton("history", "fa-clock-rotate-left", i18n("iptv_filter_history", "Tampilkan riwayat")),
        createToolButton("all", "fa-list-ul", i18n("iptv_filter_all", "Tampilkan semua channel")),
      );
      playlist.appendChild(tools);
    }

    const search = actionBar.querySelector("#search_channels");
    const deepSearch = actionBar.querySelector("#deep_search");
    if (search && !search.dataset.smartFavoritesBound) {
      search.dataset.smartFavoritesBound = "1";
      search.addEventListener("keyup", () => setTimeout(applyFilter, 0));
      search.addEventListener("input", () => setTimeout(applyFilter, 0));
    }
    if (deepSearch && !deepSearch.dataset.smartFavoritesBound) {
      deepSearch.dataset.smartFavoritesBound = "1";
      deepSearch.addEventListener("change", () => setTimeout(applyFilter, 0));
    }
  };

  const ensureEmptyMessage = () => {
    const playlist = document.querySelector("#playlist");
    const actionBar = playlist ? playlist.querySelector(".action-bar") : null;
    if (!playlist || !actionBar) return null;
    let empty = playlist.querySelector(".masamba-smart-empty");
    if (!empty) {
      empty = document.createElement("div");
      empty.className = "masamba-smart-empty";
      actionBar.insertAdjacentElement("afterend", empty);
    }
    return empty;
  };

  const toggleFavorite = (channel) => {
    const record = getChannelRecord(channel);
    const favorites = currentFavorites();
    if (favorites[record.key]) {
      delete favorites[record.key];
    } else {
      favorites[record.key] = record;
    }
    scheduleSave();
    refreshUi();
  };

  const rememberHistory = (channel) => {
    const record = getChannelRecord(channel);
    state.history = state.history.filter(
      (item) => !(item.playlistKey === record.playlistKey && item.key === record.key),
    );
    state.history.unshift(record);
    state.history = state.history.slice(0, MAX_HISTORY);
    scheduleSave();
    refreshUi();
  };

  const updateFavoriteButton = (button, active) => {
    const icon = button.querySelector("i");
    button.classList.toggle("active", active);
    button.title = active
      ? i18n("iptv_remove_favorite", "Hapus dari favorit")
      : i18n("iptv_add_favorite", "Tambah ke favorit");
    button.setAttribute("aria-pressed", String(active));
    icon.classList.toggle("fas", active);
    icon.classList.toggle("far", !active);
  };

  const enhanceChannels = () => {
    const favorites = currentFavorites();
    document.querySelectorAll("#playlist .channel[data-id]").forEach((channel) => {
      const record = getChannelRecord(channel);
      let button = channel.querySelector(".masamba-fav-toggle");
      let buttons = channel.querySelector(".ch-btns");
      if (!buttons) {
        buttons = document.createElement("div");
        buttons.className = "ch-btns";
        channel.appendChild(buttons);
      }
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "masamba-fav-toggle";
        button.innerHTML = '<i class="far fa-star" aria-hidden="true"></i>';
        button.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopImmediatePropagation();
          toggleFavorite(channel);
        });
        buttons.prepend(button);
      }
      const active = Boolean(favorites[record.key]);
      channel.classList.toggle("masamba-favorite-channel", active);
      updateFavoriteButton(button, active);
    });
  };

  const refreshGroups = () => {
    document.querySelectorAll("#playlist .group").forEach((group) => {
      let node = group.nextElementSibling;
      let hasVisibleChannel = false;
      while (node && !node.classList.contains("group")) {
        if (
          node.classList.contains("channel") &&
          !node.classList.contains("masamba-smart-hidden") &&
          !node.classList.contains("filtered")
        ) {
          hasVisibleChannel = true;
          break;
        }
        node = node.nextElementSibling;
      }
      group.classList.toggle("masamba-smart-hidden-group", !hasVisibleChannel && state.mode !== "all");
    });
  };

  const updateCounts = () => {
    const favoritesCount = Object.keys(currentFavorites()).length;
    const historyCount = currentHistoryKeys().size;
    document.querySelectorAll(".masamba-smart-filter").forEach((button) => {
      const mode = button.dataset.smartMode;
      const count = mode === "favorites" ? favoritesCount : mode === "history" ? historyCount : "";
      const badge = button.querySelector(".masamba-smart-count");
      if (badge) badge.textContent = count ? String(count) : "";
      button.classList.toggle("active", state.mode === mode);
      button.disabled = mode === "favorites" ? favoritesCount === 0 : mode === "history" ? historyCount === 0 : false;
    });
  };

  const applyFilter = () => {
    const favorites = currentFavorites();
    const historyKeys = currentHistoryKeys();
    let visible = 0;

    document.querySelectorAll("#playlist .channel[data-id]").forEach((channel) => {
      const record = getChannelRecord(channel);
      const favoriteMatch = Boolean(favorites[record.key]);
      const historyMatch = historyKeys.has(record.key);
      const hidden =
        (state.mode === "favorites" && !favoriteMatch) ||
        (state.mode === "history" && !historyMatch);
      channel.classList.toggle("masamba-smart-hidden", hidden);
      if (!hidden) visible += 1;
    });

    const empty = ensureEmptyMessage();
    if (empty) {
      const emptyText =
        state.mode === "favorites"
          ? i18n("iptv_favorites_empty", "Belum ada channel favorit di playlist ini.")
          : i18n("iptv_history_empty", "Belum ada riwayat channel di playlist ini.");
      empty.textContent = emptyText;
      empty.hidden = state.mode === "all" || visible > 0;
    }

    refreshGroups();
  };

  const refreshUi = () => {
    state.playlistKey = getPlaylistKey();
    ensureToolbar();
    enhanceChannels();
    updateCounts();
    applyFilter();
  };

  const bindPlaylistEvents = () => {
    const playlist = document.querySelector("#playlist");
    if (!playlist || playlist.dataset.smartFavoritesBound) return;
    playlist.dataset.smartFavoritesBound = "1";
    playlist.addEventListener(
      "click",
      (event) => {
        if (event.target.closest(".masamba-fav-toggle, .masamba-smart-filter")) return;
        const channel = event.target.closest(".channel[data-id]");
        if (channel) rememberHistory(channel);
      },
      true,
    );
    playlist.addEventListener(
      "keydown",
      (event) => {
        if (!["Enter", " "].includes(event.key)) return;
        const channel = event.target.closest(".channel[data-id]");
        if (channel) rememberHistory(channel);
      },
      true,
    );
  };

  const init = async () => {
    state.playlistKey = getPlaylistKey();
    const stored = await storageGet([FAVORITES_KEY, HISTORY_KEY]);
    state.favorites = stored[FAVORITES_KEY] || {};
    state.history = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    bindPlaylistEvents();
    refreshUi();
    const observer = new MutationObserver(() => {
      bindPlaylistEvents();
      scheduleRefresh();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
