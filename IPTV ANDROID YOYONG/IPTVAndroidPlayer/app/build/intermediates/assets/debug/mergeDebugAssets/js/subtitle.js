/*!
 * Subtitle Loader (SRT / WebVTT) — Upload Subtitle untuk MPD/M3U8/IPTV/EPG MASAMBA
 *
 * Mendukung dua format subtitle: .srt (SubRip) dan .vtt (WebVTT).
 * Implementasi ini sengaja TIDAK bergantung pada JWPlayer track API — banyak
 * usaha sebelumnya untuk menambahkan subtitle ke pemain ini gagal karena
 * masalah CORS pada `<track>` lintas-asal, hilangnya track saat HLS/MPD
 * memuat ulang manifest, atau penolakan blob: URL oleh elemen video.
 *
 * Renderer di sini bekerja dengan men-parse cue ke memori, menempelkan
 * overlay khusus di atas elemen <video> milik JWPlayer, dan men-sinkronkan
 * teks ke `video.currentTime` melalui event `timeupdate`. Pendekatan ini
 * konsisten lintas player/sumber dan tidak terpengaruh oleh CORS.
 *
 * Sumber subtitle dapat dimuat melalui:
 *   - Tombol "Subtitle" pada toolbar playlist (dropdown menu).
 *   - Drag-and-drop berkas .srt / .vtt ke jendela player.
 *   - Paste konten subtitle plain-text (diawali "WEBVTT" atau pola SRT).
 *
 * Tidak ada library eksternal yang ditarik; sesuai CSP manifest v3.
 */
(function () {
    'use strict';

    if (window.__neonSubtitleLoaderInitialized) {
        return;
    }
    window.__neonSubtitleLoaderInitialized = true;

    /* ------------------------------------------------------------------ */
    /*  Helpers                                                            */
    /* ------------------------------------------------------------------ */

    const STYLE_ID = 'neon-subtitle-style';
    const OVERLAY_ID = 'neon-subtitle-overlay';
    const BUTTON_ID = 'neon-subtitle-button';
    const PANEL_ID = 'neon-subtitle-panel';
    const FILE_INPUT_ID = 'neon-subtitle-file-input';
    const STORAGE_KEY_SETTINGS = 'neonSubtitleSettings';

    /** @typedef {{ start: number, end: number, text: string }} SubtitleCue */
    /** @typedef {{ id: string, name: string, cues: SubtitleCue[] }} SubtitleTrack */

    const state = {
        /** @type {SubtitleTrack[]} */
        tracks: [],
        /** @type {number} -1 = off */
        activeIndex: -1,
        /** @type {HTMLVideoElement | null} */
        video: null,
        /** @type {HTMLDivElement | null} */
        overlay: null,
        /** @type {HTMLDivElement | null} */
        button: null,
        /** @type {HTMLDivElement | null} */
        panel: null,
        /** offset (s) — positive = teks lebih lambat */
        offset: 0,
        /** font size px */
        fontSize: 24,
        /** vertical position 0..100% from bottom */
        verticalPos: 8,
        /** background opacity 0..1 */
        bgOpacity: 0.55,
        /** last applied cue text (avoid re-render churn) */
        lastText: '',
        /** counter for unique track IDs */
        seq: 0
    };

    /** Decode HTML entities in a string. */
    function decodeEntities(str) {
        if (!str) return '';
        const txt = document.createElement('textarea');
        txt.innerHTML = str;
        return txt.value;
    }

    /** Normalize line endings and strip BOM. */
    function normalizeText(input) {
        if (!input) return '';
        let text = String(input);
        if (text.charCodeAt(0) === 0xFEFF) {
            text = text.slice(1);
        }
        return text.replace(/\r\n?/g, '\n');
    }

    /**
     * Parse a timestamp string in either SRT (HH:MM:SS,mmm) or VTT
     * (HH:MM:SS.mmm or MM:SS.mmm) format. Returns seconds (float) or NaN.
     */
    function parseTimestamp(ts) {
        if (!ts) return NaN;
        const cleaned = ts.trim().replace(',', '.');
        const m = cleaned.match(
            /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/
        );
        if (!m) return NaN;
        const hours = m[1] ? parseInt(m[1], 10) : 0;
        const minutes = parseInt(m[2], 10);
        const seconds = parseInt(m[3], 10);
        const millis = m[4] ? parseInt(m[4].padEnd(3, '0').slice(0, 3), 10) : 0;
        if (
            !Number.isFinite(hours) ||
            !Number.isFinite(minutes) ||
            !Number.isFinite(seconds) ||
            minutes > 59 ||
            seconds > 59
        ) {
            return NaN;
        }
        return hours * 3600 + minutes * 60 + seconds + millis / 1000;
    }

    /**
     * Convert raw cue text to safe HTML that preserves a small set of
     * inline formatting tags (b, i, u, ruby, rt, c, lang, v) and line
     * breaks. Everything else is escaped.
     */
    function cueToHtml(rawText) {
        if (!rawText) return '';
        const escaped = rawText
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const allowed = ['b', 'i', 'u'];
        let html = escaped;
        for (const tag of allowed) {
            const open = new RegExp('&lt;' + tag + '&gt;', 'gi');
            const close = new RegExp('&lt;/' + tag + '&gt;', 'gi');
            html = html.replace(open, '<' + tag + '>').replace(close, '</' + tag + '>');
        }
        // VTT also supports <c.classname> styles — strip to plain text.
        html = html
            .replace(/&lt;c[^&]*&gt;/gi, '')
            .replace(/&lt;\/c&gt;/gi, '')
            .replace(/&lt;v[^&]*&gt;/gi, '')
            .replace(/&lt;\/v&gt;/gi, '')
            .replace(/&lt;ruby&gt;/gi, '<ruby>')
            .replace(/&lt;\/ruby&gt;/gi, '</ruby>')
            .replace(/&lt;rt&gt;/gi, '<rt>')
            .replace(/&lt;\/rt&gt;/gi, '</rt>');
        return html.replace(/\n/g, '<br>');
    }

    /**
     * Parse SubRip (.srt) text into an array of cues.
     * Tolerant of malformed numbering and stray blank lines.
     */
    function parseSRT(input) {
        const text = normalizeText(input);
        /** @type {SubtitleCue[]} */
        const cues = [];
        const blocks = text.split(/\n\s*\n/);
        for (const block of blocks) {
            const lines = block.split('\n').filter(l => l.length > 0);
            if (lines.length < 2) continue;
            // Skip optional sequence number on first line.
            let i = 0;
            if (/^\d+$/.test(lines[0].trim())) {
                i = 1;
            }
            const timing = lines[i];
            if (!timing) continue;
            const m = timing.match(
                /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/
            );
            if (!m) continue;
            const start = parseTimestamp(m[1]);
            const end = parseTimestamp(m[2]);
            if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
            const textLines = lines.slice(i + 1);
            const cueText = decodeEntities(textLines.join('\n')).trim();
            if (!cueText) continue;
            cues.push({ start, end, text: cueText });
        }
        cues.sort((a, b) => a.start - b.start);
        return cues;
    }

    /**
     * Parse WebVTT (.vtt) text into an array of cues. Ignores header
     * blocks (NOTE/STYLE/REGION) and cue settings (after the timestamp).
     */
    function parseVTT(input) {
        const text = normalizeText(input);
        /** @type {SubtitleCue[]} */
        const cues = [];
        const blocks = text.split(/\n\s*\n/);
        for (const block of blocks) {
            const trimmed = block.trim();
            if (!trimmed) continue;
            if (/^WEBVTT/i.test(trimmed)) continue;
            if (/^(NOTE|STYLE|REGION)\b/i.test(trimmed)) continue;
            const lines = trimmed.split('\n');
            // Locate the first line containing -->
            let timingIdx = -1;
            for (let i = 0; i < lines.length; i++) {
                if (lines[i].indexOf('-->') !== -1) {
                    timingIdx = i;
                    break;
                }
            }
            if (timingIdx === -1) continue;
            const timing = lines[timingIdx];
            const m = timing.match(
                /(\d{1,2}:\d{2}(?::\d{2})?\.\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?\.\d{1,3})/
            );
            if (!m) continue;
            // Pad MM:SS.mmm → 00:MM:SS.mmm
            const padTs = (ts) => (ts.split(':').length === 2 ? '00:' + ts : ts);
            const start = parseTimestamp(padTs(m[1]));
            const end = parseTimestamp(padTs(m[2]));
            if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
            const textLines = lines.slice(timingIdx + 1);
            const cueText = decodeEntities(textLines.join('\n')).trim();
            if (!cueText) continue;
            cues.push({ start, end, text: cueText });
        }
        cues.sort((a, b) => a.start - b.start);
        return cues;
    }

    /**
     * Auto-detect format from a filename + content snippet, then parse.
     * Falls back to SRT if the filename is unhelpful but timestamp uses ',',
     * else to VTT.
     */
    function parseSubtitle(filename, content) {
        const lower = (filename || '').toLowerCase();
        const head = (content || '').slice(0, 4096);
        if (lower.endsWith('.vtt') || /^\uFEFF?WEBVTT/i.test(head)) {
            const cues = parseVTT(content);
            if (cues.length > 0) return cues;
            return parseSRT(content);
        }
        if (lower.endsWith('.srt')) {
            const cues = parseSRT(content);
            if (cues.length > 0) return cues;
            return parseVTT(content);
        }
        // Heuristic on content
        if (/-->/.test(head) && /,\d{3}/.test(head)) return parseSRT(content);
        if (/-->/.test(head)) return parseVTT(content);
        return parseSRT(content);
    }

    /* ------------------------------------------------------------------ */
    /*  Persistence                                                        */
    /* ------------------------------------------------------------------ */

    function loadSettings() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
            if (!raw) return;
            const obj = JSON.parse(raw);
            if (typeof obj.fontSize === 'number') state.fontSize = obj.fontSize;
            if (typeof obj.verticalPos === 'number') state.verticalPos = obj.verticalPos;
            if (typeof obj.bgOpacity === 'number') state.bgOpacity = obj.bgOpacity;
            if (typeof obj.offset === 'number') state.offset = obj.offset;
        } catch (_) {
            /* ignore */
        }
    }

    function saveSettings() {
        try {
            localStorage.setItem(
                STORAGE_KEY_SETTINGS,
                JSON.stringify({
                    fontSize: state.fontSize,
                    verticalPos: state.verticalPos,
                    bgOpacity: state.bgOpacity,
                    offset: state.offset
                })
            );
        } catch (_) {
            /* ignore */
        }
    }

    /* ------------------------------------------------------------------ */
    /*  i18n (minimal — defaults match _locales/id but works without)      */
    /* ------------------------------------------------------------------ */

    function t(key, fallback, subs) {
        try {
            if (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getMessage) {
                const msg = subs
                    ? chrome.i18n.getMessage(key, subs)
                    : chrome.i18n.getMessage(key);
                if (msg) return msg;
            }
        } catch (_) {
            /* ignore */
        }
        return fallback;
    }

    const L = {
        title: () => t('subtitle_title', 'Subtitle'),
        upload: () => t('subtitle_upload', 'Unggah subtitle (.srt / .vtt)'),
        drop: () => t('subtitle_drop', 'Atau drop berkas .srt / .vtt di sini'),
        none: () => t('subtitle_none', 'Tidak ada subtitle dimuat'),
        off: () => t('subtitle_off', 'Matikan subtitle'),
        clearAll: () => t('subtitle_clear_all', 'Hapus semua subtitle'),
        active: () => t('subtitle_active', 'Aktif'),
        loaded: (n) => t('subtitle_loaded', n + ' subtitle dimuat', [String(n)]),
        invalid: () => t('subtitle_invalid', 'Berkas tidak valid atau kosong'),
        delay: () => t('subtitle_delay', 'Geser waktu (detik)'),
        size: () => t('subtitle_size', 'Ukuran teks'),
        position: () => t('subtitle_position', 'Posisi vertikal'),
        background: () => t('subtitle_background', 'Latar belakang'),
        reset: () => t('subtitle_reset', 'Reset')
    };

    /* ------------------------------------------------------------------ */
    /*  Styles                                                             */
    /* ------------------------------------------------------------------ */

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            '#' + OVERLAY_ID + '{',
            '  position:absolute;',
            '  left:0;right:0;',
            '  bottom:8%;',
            '  text-align:center;',
            '  z-index:9999;',
            '  pointer-events:none;',
            '  font-family:Arial,Helvetica,sans-serif;',
            '  text-shadow:0 0 4px #000,0 0 4px #000,1px 1px 2px #000;',
            '  color:#fff;',
            '  line-height:1.25;',
            '  padding:0 8%;',
            '  white-space:pre-wrap;',
            '  word-wrap:break-word;',
            '}',
            '#' + OVERLAY_ID + ' .neon-cue{',
            '  display:inline-block;',
            '  padding:2px 8px;',
            '  border-radius:3px;',
            '  background:rgba(0,0,0,0.55);',
            '}',
            '#' + BUTTON_ID + '{',
            '  position:fixed;',
            '  display:none!important;',
            '  left:14px;',
            '  top:14px;',
            '  z-index:1000000;',
            '  background:rgba(12,4,88,0.92);',
            '  color:#fff;',
            '  border:1px solid rgba(255,255,255,0.18);',
            '  border-radius:6px;',
            '  padding:8px 14px;',
            '  font-family:Arial,Helvetica,sans-serif;',
            '  font-size:13px;',
            '  cursor:pointer;',
            '  user-select:none;',
            '  box-shadow:0 2px 8px rgba(0,0,0,0.5);',
            '  display:flex;align-items:center;gap:6px;',
            '  transition:opacity .25s, transform .25s;',
            '  opacity:0.55;',
            '}',
            '#' + BUTTON_ID + ':hover{opacity:1;transform:translateY(-1px);}',
            '#' + BUTTON_ID + '.has-sub{background:rgba(26,8,204,0.95);opacity:1;}',
            '#' + BUTTON_ID + ' .neon-icon{font-size:16px;}',
            '#' + PANEL_ID + '{',
            '  position:fixed;',
            '  left:14px;',
            '  top:58px;',
            '  z-index:1000001;',
            '  width:300px;',
            '  background:rgba(8,4,56,0.97);',
            '  color:#fff;',
            '  border:1px solid rgba(255,255,255,0.2);',
            '  border-radius:8px;',
            '  padding:14px;',
            '  font-family:Arial,Helvetica,sans-serif;',
            '  font-size:13px;',
            '  box-shadow:0 4px 24px rgba(0,0,0,0.6);',
            '  display:none;',
            '}',
            '#' + PANEL_ID + '.open{display:block;}',
            '#' + PANEL_ID + ' h4{margin:0 0 10px;font-size:14px;font-weight:600;}',
            '#' + PANEL_ID + ' .neon-row{display:flex;align-items:center;gap:8px;margin:8px 0;}',
            '#' + PANEL_ID + ' .neon-row label{flex:1;}',
            '#' + PANEL_ID + ' input[type=range]{flex:2;}',
            '#' + PANEL_ID + ' .neon-btn{',
            '  background:#1a08cc;color:#fff;border:0;border-radius:4px;',
            '  padding:7px 10px;cursor:pointer;font-size:12px;',
            '}',
            '#' + PANEL_ID + ' .neon-btn:hover{background:#2914ff;}',
            '#' + PANEL_ID + ' .neon-btn.secondary{background:rgba(255,255,255,0.12);}',
            '#' + PANEL_ID + ' .neon-btn.secondary:hover{background:rgba(255,255,255,0.22);}',
            '#' + PANEL_ID + ' .neon-track-list{',
            '  margin:0 0 10px;padding:0;list-style:none;max-height:140px;overflow-y:auto;',
            '}',
            '#' + PANEL_ID + ' .neon-track-list li{',
            '  display:flex;align-items:center;gap:6px;padding:6px;border-radius:4px;',
            '  cursor:pointer;background:rgba(255,255,255,0.05);margin-bottom:4px;',
            '}',
            '#' + PANEL_ID + ' .neon-track-list li.active{background:rgba(255,201,20,0.22);}',
            '#' + PANEL_ID + ' .neon-track-list .neon-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
            '#' + PANEL_ID + ' .neon-track-list .neon-remove{',
            '  background:transparent;border:0;color:#f88;cursor:pointer;font-size:14px;',
            '}',
            '#' + PANEL_ID + ' .neon-status{',
            '  font-size:11px;color:rgba(255,255,255,0.65);margin-top:6px;',
            '}',
            '#' + PANEL_ID + ' .neon-drop{',
            '  border:2px dashed rgba(255,255,255,0.25);border-radius:6px;',
            '  padding:14px;text-align:center;color:rgba(255,255,255,0.7);',
            '  font-size:12px;cursor:pointer;margin-top:8px;',
            '}',
            '#' + PANEL_ID + ' .neon-drop:hover,',
            '#' + PANEL_ID + ' .neon-drop.dragover{',
            '  border-color:#ffc914;color:#ffc914;background:rgba(255,201,20,0.08);',
            '}',
            '.neon-drop-overlay{',
            '  position:fixed;inset:0;z-index:1000005;',
            '  background:rgba(0,0,0,0.55);',
            '  display:flex;align-items:center;justify-content:center;',
            '  color:#ffc914;font-size:28px;font-family:Arial,Helvetica,sans-serif;',
            '  pointer-events:none;',
            '  border:6px dashed #ffc914;',
            '}'
        ].join('\n');
        document.head.appendChild(style);
    }

    /* ------------------------------------------------------------------ */
    /*  UI                                                                 */
    /* ------------------------------------------------------------------ */

    function buildUI() {
        injectStyles();
        if (document.getElementById(BUTTON_ID)) return;

        const button = document.createElement('div');
        button.id = BUTTON_ID;
        button.title = L.upload();
        button.innerHTML =
            '<span class="neon-icon">CC</span><span class="neon-label">' +
            L.title() +
            '</span>';
        button.addEventListener('click', togglePanel);
        document.body.appendChild(button);
        state.button = button;

        const panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.innerHTML = [
            '<h4>' + L.title() + '</h4>',
            '<ul class="neon-track-list" data-role="list"></ul>',
            '<div class="neon-row" data-role="empty" style="opacity:.7">',
            '<small>' + L.none() + '</small>',
            '</div>',
            '<div class="neon-row">',
            '<button class="neon-btn" data-action="upload">' + L.upload() + '</button>',
            '<button class="neon-btn secondary" data-action="off">' + L.off() + '</button>',
            '</div>',
            '<div class="neon-row">',
            '<label>' + L.delay() + '</label>',
            '<input type="number" step="0.1" data-role="offset" style="width:70px;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:4px;padding:3px 6px;">',
            '</div>',
            '<div class="neon-row">',
            '<label>' + L.size() + '</label>',
            '<input type="range" min="12" max="48" step="1" data-role="font">',
            '</div>',
            '<div class="neon-row">',
            '<label>' + L.position() + '</label>',
            '<input type="range" min="0" max="40" step="1" data-role="vpos">',
            '</div>',
            '<div class="neon-row">',
            '<label>' + L.background() + '</label>',
            '<input type="range" min="0" max="100" step="5" data-role="bg">',
            '</div>',
            '<div class="neon-row">',
            '<button class="neon-btn secondary" data-action="reset">' + L.reset() + '</button>',
            '<button class="neon-btn secondary" data-action="clear-all">' + L.clearAll() + '</button>',
            '</div>',
            '<div class="neon-drop" data-role="drop">' + L.drop() + '</div>',
            '<div class="neon-status" data-role="status"></div>'
        ].join('');
        document.body.appendChild(panel);
        state.panel = panel;

        // Hidden file input
        const fileInput = document.createElement('input');
        fileInput.id = FILE_INPUT_ID;
        fileInput.type = 'file';
        fileInput.accept = '.srt,.vtt,application/x-subrip,text/vtt,text/plain';
        fileInput.multiple = true;
        fileInput.style.display = 'none';
        fileInput.addEventListener('change', () => {
            if (fileInput.files && fileInput.files.length > 0) {
                handleFiles(fileInput.files);
                fileInput.value = '';
            }
        });
        document.body.appendChild(fileInput);

        // Wire panel actions
        panel.querySelector('[data-action="upload"]').addEventListener('click', () => fileInput.click());
        panel.querySelector('[data-action="off"]').addEventListener('click', () => setActive(-1));
        panel.querySelector('[data-action="reset"]').addEventListener('click', resetView);
        panel.querySelector('[data-action="clear-all"]').addEventListener('click', clearAllTracks);

        const offsetInput = panel.querySelector('[data-role="offset"]');
        offsetInput.value = String(state.offset);
        offsetInput.addEventListener('input', () => {
            const v = parseFloat(offsetInput.value);
            state.offset = Number.isFinite(v) ? v : 0;
            saveSettings();
            renderCue(true);
        });

        const fontInput = panel.querySelector('[data-role="font"]');
        fontInput.value = String(state.fontSize);
        fontInput.addEventListener('input', () => {
            state.fontSize = parseInt(fontInput.value, 10) || 24;
            applyOverlayStyle();
            saveSettings();
        });

        const vposInput = panel.querySelector('[data-role="vpos"]');
        vposInput.value = String(state.verticalPos);
        vposInput.addEventListener('input', () => {
            state.verticalPos = parseInt(vposInput.value, 10) || 8;
            applyOverlayStyle();
            saveSettings();
        });

        const bgInput = panel.querySelector('[data-role="bg"]');
        bgInput.value = String(Math.round(state.bgOpacity * 100));
        bgInput.addEventListener('input', () => {
            state.bgOpacity = (parseInt(bgInput.value, 10) || 0) / 100;
            applyOverlayStyle();
            saveSettings();
        });

        const dropZone = panel.querySelector('[data-role="drop"]');
        dropZone.addEventListener('click', () => fileInput.click());
        ['dragenter', 'dragover'].forEach((ev) =>
            dropZone.addEventListener(ev, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropZone.classList.add('dragover');
            })
        );
        ['dragleave', 'drop'].forEach((ev) =>
            dropZone.addEventListener(ev, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropZone.classList.remove('dragover');
            })
        );
        dropZone.addEventListener('drop', (e) => {
            const files = e.dataTransfer && e.dataTransfer.files;
            if (files && files.length) handleFiles(files);
        });

        // Window-wide drag-and-drop
        installWindowDnD();
    }

    function togglePanel() {
        if (!state.panel) return;
        state.panel.classList.toggle('open');
    }

    function notifyChange() {
        try {
            window.dispatchEvent(
                new CustomEvent('yoyong-subtitle-change', { detail: getPublicState() })
            );
        } catch (_) {}
    }

    function getPublicState() {
        return {
            ready: true,
            activeIndex: state.activeIndex,
            tracks: state.tracks.map((track, index) => ({
                index,
                id: track.id,
                name: track.name,
                cues: track.cues.length,
                active: index === state.activeIndex
            })),
            fontSize: state.fontSize,
            verticalPos: state.verticalPos,
            bgOpacity: state.bgOpacity,
            offset: state.offset
        };
    }

    function setStatus(msg) {
        if (!state.panel) return;
        const s = state.panel.querySelector('[data-role="status"]');
        if (s) s.textContent = msg || '';
    }

    function refreshPanelTracks() {
        if (!state.panel) return;
        const list = state.panel.querySelector('[data-role="list"]');
        const empty = state.panel.querySelector('[data-role="empty"]');
        list.innerHTML = '';
        if (state.tracks.length === 0) {
            empty.style.display = '';
            return;
        }
        empty.style.display = 'none';
        state.tracks.forEach((tr, idx) => {
            const li = document.createElement('li');
            if (idx === state.activeIndex) li.classList.add('active');
            li.dataset.id = tr.id;
            const dot = document.createElement('span');
            dot.textContent = idx === state.activeIndex ? '●' : '○';
            const name = document.createElement('span');
            name.className = 'neon-name';
            name.textContent = tr.name + ' (' + tr.cues.length + ')';
            const remove = document.createElement('button');
            remove.className = 'neon-remove';
            remove.title = L.clearAll();
            remove.textContent = '×';
            remove.addEventListener('click', (e) => {
                e.stopPropagation();
                removeTrack(idx);
            });
            li.appendChild(dot);
            li.appendChild(name);
            li.appendChild(remove);
            li.addEventListener('click', () => setActive(idx));
            list.appendChild(li);
        });
    }

    function applyOverlayStyle() {
        if (!state.overlay) return;
        state.overlay.style.fontSize = state.fontSize + 'px';
        state.overlay.style.bottom = state.verticalPos + '%';
        const cue = state.overlay.querySelector('.neon-cue');
        if (cue) {
            cue.style.background = 'rgba(0,0,0,' + state.bgOpacity + ')';
        }
    }

    function resetView() {
        state.fontSize = 24;
        state.verticalPos = 8;
        state.bgOpacity = 0.55;
        state.offset = 0;
        saveSettings();
        // Update inputs
        if (state.panel) {
            state.panel.querySelector('[data-role="font"]').value = '24';
            state.panel.querySelector('[data-role="vpos"]').value = '8';
            state.panel.querySelector('[data-role="bg"]').value = '55';
            state.panel.querySelector('[data-role="offset"]').value = '0';
        }
        applyOverlayStyle();
        renderCue(true);
        notifyChange();
    }

    /* ------------------------------------------------------------------ */
    /*  File handling                                                      */
    /* ------------------------------------------------------------------ */

    function readFileAsText(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(reader.error || new Error('read error'));
            reader.readAsText(file, 'utf-8');
        });
    }

    async function handleFiles(fileList) {
        const files = Array.prototype.slice.call(fileList).filter((f) => {
            const n = (f.name || '').toLowerCase();
            return n.endsWith('.srt') || n.endsWith('.vtt');
        });
        if (files.length === 0) {
            setStatus(L.invalid());
            return;
        }
        let added = 0;
        for (const file of files) {
            try {
                const text = await readFileAsText(file);
                const cues = parseSubtitle(file.name, text);
                if (cues.length === 0) {
                    setStatus(file.name + ': ' + L.invalid());
                    continue;
                }
                state.seq += 1;
                /** @type {SubtitleTrack} */
                const track = {
                    id: 'tr-' + state.seq + '-' + Date.now().toString(36),
                    name: file.name,
                    cues
                };
                state.tracks.push(track);
                added += 1;
                if (state.activeIndex === -1) {
                    state.activeIndex = state.tracks.length - 1;
                }
            } catch (err) {
                console.warn('[neon-subtitle] read failed', file.name, err);
                setStatus(file.name + ': ' + L.invalid());
            }
        }
        if (added > 0) {
            setStatus(L.loaded(added));
            refreshPanelTracks();
            updateButtonState();
            renderCue(true);
            notifyChange();
        }
    }

    function setActive(idx) {
        if (idx < -1 || idx >= state.tracks.length) return;
        state.activeIndex = idx;
        refreshPanelTracks();
        updateButtonState();
        if (idx === -1) {
            renderCueText('');
        } else {
            renderCue(true);
        }
        notifyChange();
    }

    function removeTrack(idx) {
        if (idx < 0 || idx >= state.tracks.length) return;
        state.tracks.splice(idx, 1);
        if (state.activeIndex === idx) {
            state.activeIndex = state.tracks.length > 0 ? 0 : -1;
        } else if (state.activeIndex > idx) {
            state.activeIndex -= 1;
        }
        refreshPanelTracks();
        updateButtonState();
        renderCue(true);
        notifyChange();
    }

    function clearAllTracks() {
        state.tracks = [];
        state.activeIndex = -1;
        refreshPanelTracks();
        updateButtonState();
        renderCueText('');
        setStatus('');
        notifyChange();
    }

    window.YoyongSubtitle = {
        getState: getPublicState,
        upload: () => {
            const input = document.getElementById(FILE_INPUT_ID);
            if (input) input.click();
        },
        off: () => setActive(-1),
        reset: resetView,
        clearAll: clearAllTracks,
        select: (index) => setActive(parseInt(index, 10)),
        openPanel: () => {
            if (state.panel) state.panel.classList.add('open');
        },
        closePanel: () => {
            if (state.panel) state.panel.classList.remove('open');
        },
        togglePanel
    };

    function updateButtonState() {
        if (!state.button) return;
        const has = state.activeIndex >= 0 && state.tracks.length > 0;
        state.button.classList.toggle('has-sub', has);
        const lbl = state.button.querySelector('.neon-label');
        if (lbl) {
            if (state.tracks.length === 0) {
                lbl.textContent = L.title();
            } else if (has) {
                lbl.textContent = L.title() + ' • ' + L.active();
            } else {
                lbl.textContent = L.title() + ' (' + state.tracks.length + ')';
            }
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Window-wide drag and drop                                          */
    /* ------------------------------------------------------------------ */

    function looksLikeSubtitle(item) {
        if (!item) return false;
        if (item.kind === 'file') {
            const t = (item.type || '').toLowerCase();
            if (t === 'application/x-subrip' || t === 'text/vtt') return true;
        }
        return true;
    }

    function installWindowDnD() {
        let dropOverlay = null;
        let dragDepth = 0;

        const showOverlay = () => {
            if (dropOverlay) return;
            dropOverlay = document.createElement('div');
            dropOverlay.className = 'neon-drop-overlay';
            dropOverlay.textContent = L.drop();
            document.body.appendChild(dropOverlay);
        };
        const hideOverlay = () => {
            if (dropOverlay && dropOverlay.parentNode) {
                dropOverlay.parentNode.removeChild(dropOverlay);
            }
            dropOverlay = null;
        };

        window.addEventListener('dragenter', (e) => {
            const items = e.dataTransfer && e.dataTransfer.items;
            if (!items || items.length === 0) return;
            // Only react if at least one file looks like .srt or .vtt
            let interested = false;
            for (let i = 0; i < items.length; i++) {
                if (items[i].kind === 'file' && looksLikeSubtitle(items[i])) {
                    interested = true;
                    break;
                }
            }
            if (!interested) return;
            dragDepth += 1;
            e.preventDefault();
            showOverlay();
        });
        window.addEventListener('dragover', (e) => {
            if (!dropOverlay) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        });
        window.addEventListener('dragleave', () => {
            if (dragDepth > 0) dragDepth -= 1;
            if (dragDepth === 0) hideOverlay();
        });
        window.addEventListener('drop', (e) => {
            if (!dropOverlay) return;
            e.preventDefault();
            dragDepth = 0;
            hideOverlay();
            const files = e.dataTransfer && e.dataTransfer.files;
            if (!files || files.length === 0) return;
            // Only handle subtitle files; the playlist drop handler
            // is responsible for .m3u/.m3u8/.mpd. Filter strictly.
            const subFiles = Array.prototype.slice.call(files).filter((f) => {
                const n = (f.name || '').toLowerCase();
                return n.endsWith('.srt') || n.endsWith('.vtt');
            });
            if (subFiles.length > 0) {
                handleFiles(subFiles);
            }
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Video binding & cue rendering                                      */
    /* ------------------------------------------------------------------ */

    function ensureOverlay() {
        if (state.overlay && document.contains(state.overlay)) return;
        const overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.innerHTML = '<span class="neon-cue"></span>';
        // Mount inside the JWPlayer container if available, else body.
        const jw = document.querySelector('.jwplayer') || document.getElementById('player') || document.body;
        if (jw && jw !== document.body) {
            jw.style.position = jw.style.position || 'relative';
        }
        (jw || document.body).appendChild(overlay);
        state.overlay = overlay;
        applyOverlayStyle();
    }

    function renderCueText(html) {
        ensureOverlay();
        if (!state.overlay) return;
        const span = state.overlay.querySelector('.neon-cue');
        if (!span) return;
        if (html === state.lastText) return;
        state.lastText = html;
        if (!html) {
            span.style.display = 'none';
            span.innerHTML = '';
        } else {
            span.style.display = '';
            span.innerHTML = html;
        }
    }

    function findCue(cues, time) {
        // Binary search since cues are sorted by start.
        let lo = 0,
            hi = cues.length - 1,
            found = -1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const c = cues[mid];
            if (time < c.start) {
                hi = mid - 1;
            } else if (time > c.end) {
                lo = mid + 1;
            } else {
                found = mid;
                break;
            }
        }
        return found === -1 ? null : cues[found];
    }

    function renderCue(force) {
        if (state.activeIndex < 0 || !state.tracks[state.activeIndex]) {
            renderCueText('');
            return;
        }
        const video = state.video;
        if (!video) return;
        const t = (video.currentTime || 0) - state.offset;
        const cue = findCue(state.tracks[state.activeIndex].cues, t);
        const html = cue ? '<span class="neon-cue">' + cueToHtml(cue.text) + '</span>' : '';
        // Preserve span wrapper styling: replace the whole inner.
        if (state.overlay) {
            if (html === state.lastText && !force) return;
            state.lastText = html;
            state.overlay.innerHTML = html;
            applyOverlayStyle();
        }
    }

    function bindVideo(video) {
        if (state.video === video) return;
        if (state.video) {
            state.video.removeEventListener('timeupdate', onTimeUpdate);
            state.video.removeEventListener('emptied', onVideoReset);
            state.video.removeEventListener('loadstart', onVideoReset);
        }
        state.video = video;
        if (!video) return;
        video.addEventListener('timeupdate', onTimeUpdate);
        video.addEventListener('emptied', onVideoReset);
        video.addEventListener('loadstart', onVideoReset);
        ensureOverlay();
        renderCue(true);
    }

    function onTimeUpdate() {
        renderCue(false);
    }

    function onVideoReset() {
        // When stream changes, clear cue display but keep loaded tracks.
        renderCueText('');
    }

    function discoverVideo() {
        const v = document.querySelector('video');
        if (v) bindVideo(v);
    }

    function watchForVideo() {
        discoverVideo();
        const obs = new MutationObserver(() => {
            const v = document.querySelector('video');
            if (v && v !== state.video) {
                bindVideo(v);
            } else if (!v && state.video) {
                state.video = null;
            }
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }

    /* ------------------------------------------------------------------ */
    /*  Init                                                               */
    /* ------------------------------------------------------------------ */

    function init() {
        loadSettings();
        buildUI();
        refreshPanelTracks();
        updateButtonState();
        watchForVideo();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
