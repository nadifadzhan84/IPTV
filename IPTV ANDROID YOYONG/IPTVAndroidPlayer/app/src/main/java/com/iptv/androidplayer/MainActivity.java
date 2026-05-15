package com.iptv.androidplayer;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.ComponentCallbacks2;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import androidx.core.content.FileProvider;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.dash.DashMediaSource;
import androidx.media3.exoplayer.hls.HlsMediaSource;
import androidx.media3.exoplayer.rtsp.RtspMediaSource;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.source.MediaSource;
import androidx.media3.exoplayer.source.ProgressiveMediaSource;
import androidx.media3.extractor.DefaultExtractorsFactory;
import androidx.media3.extractor.ts.DefaultTsPayloadReaderFactory;
import androidx.media3.extractor.ts.TsExtractor;
import androidx.media3.ui.PlayerView;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLDecoder;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

import org.json.JSONArray;
import org.json.JSONObject;

@UnstableApi
public class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String ASSET_ORIGIN = "https://" + ASSET_HOST + "/";
    private static final String START_URL =
            ASSET_ORIGIN + "iptv/player.html#" + ASSET_ORIGIN + "IPTV%20INDONESIA.m3u";
    private static final String RETURN_DASHBOARD_SCRIPT =
            "try{sessionStorage.setItem('ym_return_dashboard_tab','live')}catch(e){}";
    private static final String SETTINGS_CLOSE_FIX_SCRIPT =
            "(function(){"
                    + "if(window.__ymCloseFix)return;window.__ymCloseFix=true;"
                    + "var playerUrl='/iptv/player.html#https://appassets.androidplatform.net/IPTV%20INDONESIA.m3u';"
                    + "function mark(){try{sessionStorage.setItem('ym_return_dashboard_tab','live')}catch(e){}}"
                    + "function go(){mark();location.href=playerUrl}"
                    + "function close(ev){if(ev){ev.preventDefault();ev.stopPropagation();}"
                    + "mark();try{if(parent&&parent!==window){parent.postMessage({type:'settings-close',tab:'live'},location.origin);return}}catch(e){}go()}"
                    + "function addOptionsButton(){if(location.pathname.indexOf('/pages/options.html')<0||document.getElementById('ym-options-close'))return;"
                    + "var b=document.createElement('button');b.id='ym-options-close';b.type='button';b.textContent='X';b.setAttribute('aria-label','Tutup menu');"
                    + "b.style.cssText='position:fixed;top:10px;right:12px;z-index:2147483647;width:48px;height:48px;border-radius:12px;border:1px solid rgba(255,255,255,.32);background:rgba(16,18,28,.92);color:#fff;font:800 24px/1 Arial,Helvetica,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,.38);cursor:pointer';"
                    + "document.body.appendChild(b)}"
                    + "addOptionsButton();"
                    + "document.addEventListener('click',function(ev){var t=ev.target.closest&&ev.target.closest('#ym-settings-close,#ym-options-close,.ym-settings-android-close,.ym-settings-overlay-close');if(t)close(ev)},true);"
                    + "document.addEventListener('keydown',function(ev){if(ev.key==='Escape')close(ev)},true);"
                    + "})();";

    private FrameLayout root;
    private WebView webView;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private FrameLayout nativePlayerContainer;
    private PlayerView nativePlayerView;
    private ExoPlayer nativePlayer;
    private String nativePlayerStreamUrl;
    private Map<String, String> nativePlayerHeaders;
    private String nativePlayerUserAgent;
    private boolean nativePlayerFallbackTried;
    private final Map<String, String> injectedRequestHeaders = Collections.synchronizedMap(new HashMap<>());
    private long currentDownloadId = -1;
    private BroadcastReceiver downloadReceiver;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        root = new FrameLayout(this);
        webView = new WebView(this);
        root.setBackgroundColor(Color.BLACK);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setContentView(root);

        configureWebView();
        enterImmersiveMode();

        if (savedInstanceState == null) {
            webView.loadUrl(START_URL);
        } else {
            webView.restoreState(savedInstanceState);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.resumeTimers();
        webView.onResume();
        enterImmersiveMode();
    }

    @Override
    protected void onPause() {
        if (nativePlayer != null) {
            nativePlayer.pause();
        }
        webView.onPause();
        webView.pauseTimers();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        releaseNativePlayer();
        if (downloadReceiver != null) {
            try { unregisterReceiver(downloadReceiver); } catch (Exception ignored) {}
            downloadReceiver = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.removeJavascriptInterface("AndroidBridge");
            webView.removeAllViews();
            root.removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (webView != null && level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            webView.clearCache(false);
        }
    }

    @Override
    public void onBackPressed() {
        if (nativePlayerContainer != null) {
            releaseNativePlayer();
            return;
        }
        if (customView != null) {
            hideCustomView();
            return;
        }
        if (webView != null && isExtensionUtilityPage(webView.getUrl())) {
            returnToDashboard();
            return;
        }
        if (webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    private String playNativePlayer(String url, String title, String headersJson) {
        String streamUrl = url == null ? "" : url.trim();
        if (streamUrl.isEmpty()) {
            return "EMPTY_URL";
        }
        Map<String, String> headers = parseRequestHeaders(headersJson);
        runOnUiThread(() -> startNativePlayer(streamUrl, title, headers));
        return "OK";
    }

    private void startNativePlayer(String streamUrl, String title, Map<String, String> headers) {
        try {
            if (customView != null) {
                hideCustomView();
            }
            releaseNativePlayer();

            FrameLayout container = new FrameLayout(this);
            container.setBackgroundColor(Color.BLACK);

            PlayerView playerView = new PlayerView(this);
            playerView.setUseController(true);
            container.addView(playerView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));

            Button close = new Button(this);
            close.setText("X");
            close.setTextColor(Color.WHITE);
            close.setTextSize(22);
            close.setBackgroundColor(Color.argb(205, 16, 18, 28));
            FrameLayout.LayoutParams closeParams = new FrameLayout.LayoutParams(dp(56), dp(56));
            closeParams.gravity = Gravity.TOP | Gravity.END;
            closeParams.setMargins(0, dp(10), dp(12), 0);
            container.addView(close, closeParams);
            close.setOnClickListener(v -> releaseNativePlayer());

            root.addView(container, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));
            webView.setVisibility(View.GONE);

            Map<String, String> requestHeaders = new HashMap<>(headers);
            String userAgent = removeHeaderIgnoreCase(requestHeaders, "User-Agent");
            if (userAgent == null || userAgent.trim().isEmpty()) {
                userAgent = "YoyongMasambaTV/" + BuildConfig.VERSION_NAME;
            }

            DefaultHttpDataSource.Factory httpFactory = buildHttpDataSourceFactory(userAgent, requestHeaders);
            DefaultMediaSourceFactory mediaSourceFactory = new DefaultMediaSourceFactory(httpFactory);

            ExoPlayer player = new ExoPlayer.Builder(this)
                    .setMediaSourceFactory(mediaSourceFactory)
                    .build();
            playerView.setPlayer(player);
            player.addListener(new Player.Listener() {
                @Override
                public void onPlayerError(PlaybackException error) {
                    if (!nativePlayerFallbackTried && nativePlayer != null && nativePlayerStreamUrl != null) {
                        nativePlayerFallbackTried = true;
                        Toast.makeText(MainActivity.this,
                                "Native player retry MPEG-TS (" + error.getErrorCodeName() + ")",
                                Toast.LENGTH_SHORT).show();
                        retryAsProgressiveMpegTs();
                    } else {
                        Toast.makeText(MainActivity.this,
                                "Native player gagal: " + error.getErrorCodeName(),
                                Toast.LENGTH_LONG).show();
                    }
                }
            });

            MediaSource mediaSource = buildMediaSourceForUrl(streamUrl, httpFactory);
            if (mediaSource != null) {
                player.setMediaSource(mediaSource);
            } else {
                player.setMediaItem(buildMediaItemForUrl(streamUrl));
            }
            player.prepare();
            player.play();

            nativePlayerContainer = container;
            nativePlayerView = playerView;
            nativePlayer = player;
            nativePlayerStreamUrl = streamUrl;
            nativePlayerHeaders = requestHeaders;
            nativePlayerUserAgent = userAgent;
            nativePlayerFallbackTried = false;
            enterImmersiveMode();
            Toast.makeText(this, "Memutar via native player", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            releaseNativePlayer();
            Toast.makeText(this, "Gagal membuka native player: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private DefaultHttpDataSource.Factory buildHttpDataSourceFactory(
            String userAgent,
            Map<String, String> requestHeaders
    ) {
        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(10000)
                .setReadTimeoutMs(30000)
                .setUserAgent(userAgent);
        if (requestHeaders != null && !requestHeaders.isEmpty()) {
            httpFactory.setDefaultRequestProperties(requestHeaders);
        }
        return httpFactory;
    }

    private MediaItem buildMediaItemForUrl(String streamUrl) {
        MediaItem.Builder builder = new MediaItem.Builder().setUri(Uri.parse(streamUrl));
        String mime = inferMimeType(streamUrl);
        if (mime != null) {
            builder.setMimeType(mime);
        }
        return builder.build();
    }

    private String inferMimeType(String streamUrl) {
        if (streamUrl == null) return null;
        String lower = streamUrl.toLowerCase(Locale.US);
        if (lower.contains(".m3u8")) return MimeTypes.APPLICATION_M3U8;
        if (lower.contains(".mpd")) return MimeTypes.APPLICATION_MPD;
        if (lower.contains(".ism") || lower.contains(".isml")) return MimeTypes.APPLICATION_SS;
        if (lower.startsWith("rtsp://") || lower.startsWith("rtmp://")) return MimeTypes.APPLICATION_RTSP;
        if (lower.endsWith(".ts") || lower.contains("/mpegts")) return MimeTypes.VIDEO_MP2T;
        // Tanpa ekstensi yang dikenal -> kemungkinan besar Xtream raw MPEG-TS.
        try {
            Uri uri = Uri.parse(streamUrl);
            String path = uri.getPath();
            if (path != null) {
                String last = path;
                int slash = last.lastIndexOf('/');
                if (slash >= 0) last = last.substring(slash + 1);
                boolean noWebExt = !last.matches("(?i).+\\.(html?|xml|json|js|css|jpe?g|png|gif|svg|webp|txt|pdf|mp4|m4v|webm|mov|mkv)$");
                if (noWebExt) {
                    return MimeTypes.VIDEO_MP2T;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private MediaSource buildMediaSourceForUrl(
            String streamUrl,
            DefaultHttpDataSource.Factory httpFactory
    ) {
        try {
            String lower = streamUrl.toLowerCase(Locale.US);
            MediaItem mediaItem = buildMediaItemForUrl(streamUrl);
            if (lower.contains(".m3u8")) {
                return new HlsMediaSource.Factory(httpFactory).createMediaSource(mediaItem);
            }
            if (lower.contains(".mpd")) {
                return new DashMediaSource.Factory(httpFactory).createMediaSource(mediaItem);
            }
            if (lower.startsWith("rtsp://")) {
                return new RtspMediaSource.Factory().createMediaSource(mediaItem);
            }
            // Default: progressive dengan TS extractor aktif -> kompatibel Xtream/MPEG-TS mentah.
            return buildProgressiveMpegTsSource(streamUrl, httpFactory);
        } catch (Exception ignored) {
            return null;
        }
    }

    private MediaSource buildProgressiveMpegTsSource(
            String streamUrl,
            DefaultHttpDataSource.Factory httpFactory
    ) {
        DefaultExtractorsFactory extractorsFactory = new DefaultExtractorsFactory()
                .setConstantBitrateSeekingEnabled(true)
                .setTsExtractorFlags(
                        DefaultTsPayloadReaderFactory.FLAG_ALLOW_NON_IDR_KEYFRAMES
                                | DefaultTsPayloadReaderFactory.FLAG_DETECT_ACCESS_UNITS
                )
                .setTsExtractorMode(TsExtractor.MODE_SINGLE_PMT);
        MediaItem mediaItem = new MediaItem.Builder()
                .setUri(Uri.parse(streamUrl))
                .setMimeType(MimeTypes.VIDEO_MP2T)
                .build();
        return new ProgressiveMediaSource.Factory(httpFactory, extractorsFactory)
                .createMediaSource(mediaItem);
    }

    private void retryAsProgressiveMpegTs() {
        if (nativePlayer == null || nativePlayerStreamUrl == null) {
            return;
        }
        try {
            DefaultHttpDataSource.Factory httpFactory = buildHttpDataSourceFactory(
                    nativePlayerUserAgent != null ? nativePlayerUserAgent : "YoyongMasambaTV/" + BuildConfig.VERSION_NAME,
                    nativePlayerHeaders
            );
            MediaSource fallback = buildProgressiveMpegTsSource(nativePlayerStreamUrl, httpFactory);
            nativePlayer.setMediaSource(fallback);
            nativePlayer.prepare();
            nativePlayer.play();
        } catch (Exception e) {
            Toast.makeText(this, "Retry MPEG-TS gagal: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void releaseNativePlayer() {
        if (nativePlayer != null) {
            nativePlayer.release();
            nativePlayer = null;
        }
        if (nativePlayerView != null) {
            nativePlayerView.setPlayer(null);
            nativePlayerView = null;
        }
        if (nativePlayerContainer != null) {
            try {
                root.removeView(nativePlayerContainer);
            } catch (Exception ignored) {}
            nativePlayerContainer = null;
        }
        nativePlayerStreamUrl = null;
        nativePlayerHeaders = null;
        nativePlayerUserAgent = null;
        nativePlayerFallbackTried = false;
        if (webView != null) {
            webView.setVisibility(View.VISIBLE);
        }
        enterImmersiveMode();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private String removeHeaderIgnoreCase(Map<String, String> headers, String key) {
        String found = null;
        for (String name : headers.keySet()) {
            if (name != null && name.equalsIgnoreCase(key)) {
                found = name;
                break;
            }
        }
        return found == null ? null : headers.remove(found);
    }

    private boolean isExtensionUtilityPage(String url) {
        if (url == null) return false;
        return url.contains("/pages/settings.html")
                || url.contains("/pages/options.html")
                || url.contains("/pages/changelog.html")
                || url.contains("/pages/clearkey.html");
    }

    private void returnToDashboard() {
        if (webView == null) return;
        webView.evaluateJavascript(RETURN_DASHBOARD_SCRIPT, null);
        webView.loadUrl(START_URL);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebView.setWebContentsDebuggingEnabled(
                (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0
        );

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setOffscreenPreRaster(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUserAgentString(settings.getUserAgentString() + " IPTVAndroidPlayer/1.0");

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setBackgroundColor(Color.BLACK);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebViewClient(new IptvWebViewClient());
        webView.setWebChromeClient(new IptvChromeClient());
    }

    private void enterImmersiveMode() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        );
    }

    private WebResourceResponse serveAsset(Uri uri) {
        String rawPath = uri.getPath();
        if (rawPath == null || rawPath.equals("/")) {
            rawPath = "/iptv/player.html";
        }

        String assetPath;
        try {
            assetPath = URLDecoder.decode(trimLeadingSlash(rawPath), "UTF-8");
        } catch (Exception ignored) {
            return emptyResponse(400, "Bad Request");
        }
        if (assetPath.contains("..")) {
            return emptyResponse(403, "Forbidden");
        }

        try {
            InputStream stream = getAssets().open(assetPath);
            return responseFor(assetPath, 200, "OK", stream, corsHeaders(new HashMap<>()));
        } catch (IOException ignored) {
            return emptyResponse(404, "Not Found");
        }
    }

    private WebResourceResponse proxyNetwork(WebResourceRequest request) {
        String method = request.getMethod() == null ? "GET" : request.getMethod().toUpperCase(Locale.US);
        if ("OPTIONS".equals(method)) {
            return emptyResponse(204, "No Content");
        }
        if (!"GET".equals(method) && !"HEAD".equals(method)) {
            return null;
        }

        HttpURLConnection connection = null;
        try {
            URL url = new URL(request.getUrl().toString());
            connection = (HttpURLConnection) url.openConnection();
            connection.setInstanceFollowRedirects(true);
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(20000);
            connection.setUseCaches(true);
            connection.setRequestMethod(method);

            for (Map.Entry<String, String> header : request.getRequestHeaders().entrySet()) {
                String key = header.getKey();
                if (key == null || shouldSkipRequestHeader(key)) {
                    continue;
                }
                connection.setRequestProperty(key, header.getValue());
            }
            synchronized (injectedRequestHeaders) {
                for (Map.Entry<String, String> header : injectedRequestHeaders.entrySet()) {
                    if (!shouldSkipRequestHeader(header.getKey())) {
                        connection.setRequestProperty(header.getKey(), header.getValue());
                    }
                }
            }

            int statusCode = connection.getResponseCode();
            String reason = connection.getResponseMessage();
            if (reason == null || reason.isEmpty()) {
                reason = statusCode >= 400 ? "Error" : "OK";
            }

            InputStream stream = "HEAD".equals(method)
                    ? new ByteArrayInputStream(new byte[0])
                    : statusCode >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (stream == null) {
                stream = new ByteArrayInputStream(new byte[0]);
            }

            Map<String, String> headers = flattenHeaders(connection);
            corsHeaders(headers);
            String mime = mimeFor(request.getUrl().getPath(), connection.getContentType());
            String encoding = charsetFor(mime, connection.getContentType());
            return new WebResourceResponse(
                    mime,
                    encoding,
                    statusCode,
                    reason,
                    headers,
                    new DisconnectingInputStream(stream, connection)
            );
        } catch (Exception ignored) {
            if (connection != null) {
                connection.disconnect();
            }
            return null;
        }
    }

    private WebResourceResponse responseFor(
            String path,
            int statusCode,
            String reason,
            InputStream stream,
            Map<String, String> headers
    ) {
        String mime = mimeFor(path, null);
        return new WebResourceResponse(
                mime,
                charsetFor(mime, null),
                statusCode,
                reason,
                headers,
                stream
        );
    }

    private WebResourceResponse emptyResponse(int statusCode, String reason) {
        return new WebResourceResponse(
                "text/plain",
                "UTF-8",
                statusCode,
                reason,
                corsHeaders(new HashMap<>()),
                new ByteArrayInputStream(new byte[0])
        );
    }

    private Map<String, String> flattenHeaders(HttpURLConnection connection) {
        Map<String, String> headers = new HashMap<>();
        for (Map.Entry<String, java.util.List<String>> entry : connection.getHeaderFields().entrySet()) {
            if (entry.getKey() != null && entry.getValue() != null && !entry.getValue().isEmpty()) {
                headers.put(entry.getKey(), entry.getValue().get(0));
            }
        }
        return headers;
    }

    private Map<String, String> corsHeaders(Map<String, String> headers) {
        headers.put("Access-Control-Allow-Origin", "*");
        headers.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
        headers.put("Access-Control-Allow-Headers", "*");
        headers.put("Timing-Allow-Origin", "*");
        return headers;
    }

    private boolean shouldSkipRequestHeader(String key) {
        String lower = key.toLowerCase(Locale.US);
        return lower.equals("host")
                || lower.equals("connection")
                || lower.equals("content-length")
                || lower.equals("accept-encoding");
    }

    private Map<String, String> parseRequestHeaders(String json) {
        Map<String, String> parsed = new HashMap<>();
        if (json == null || json.trim().isEmpty()) {
            return parsed;
        }
        try {
            Object root = json.trim().startsWith("[") ? new JSONArray(json) : new JSONObject(json);
            if (root instanceof JSONArray) {
                JSONArray headers = (JSONArray) root;
                for (int i = 0; i < headers.length(); i++) {
                    JSONObject item = headers.optJSONObject(i);
                    if (item == null) {
                        continue;
                    }
                    String name = item.optString("header", "");
                    String value = item.optString("value", "");
                    if (!name.isEmpty() && !value.isEmpty() && !shouldSkipRequestHeader(name)) {
                        parsed.put(name, value);
                    }
                }
            } else {
                JSONObject headers = (JSONObject) root;
                JSONArray names = headers.names();
                if (names != null) {
                    for (int i = 0; i < names.length(); i++) {
                        String name = names.optString(i, "");
                        String value = headers.optString(name, "");
                        if (!name.isEmpty() && !value.isEmpty() && !shouldSkipRequestHeader(name)) {
                            parsed.put(name, value);
                        }
                    }
                }
            }
        } catch (Exception ignored) {
            parsed.clear();
        }
        return parsed;
    }

    private String trimLeadingSlash(String path) {
        while (path.startsWith("/")) {
            path = path.substring(1);
        }
        return path;
    }

    private String mimeFor(String path, String contentType) {
        if (contentType != null && !contentType.trim().isEmpty()) {
            return contentType.split(";")[0].trim();
        }

        String lower = path == null ? "" : path.toLowerCase(Locale.US);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
        if (lower.endsWith(".m3u")) return "audio/x-mpegurl";
        if (lower.endsWith(".mpd")) return "application/dash+xml";
        if (lower.endsWith(".ts")) return "video/mp2t";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".webm")) return "video/webm";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".ttf")) return "font/ttf";

        String guessed = URLConnection.guessContentTypeFromName(path);
        return guessed == null ? "application/octet-stream" : guessed;
    }

    private String charsetFor(String mime, String contentType) {
        if (contentType != null) {
            for (String part : contentType.split(";")) {
                String trimmed = part.trim().toLowerCase(Locale.US);
                if (trimmed.startsWith("charset=")) {
                    return trimmed.substring("charset=".length());
                }
            }
        }

        if (mime != null && (mime.startsWith("text/")
                || mime.equals("application/javascript")
                || mime.equals("application/json")
                || mime.equals("application/dash+xml")
                || mime.equals("application/vnd.apple.mpegurl")
                || mime.equals("audio/x-mpegurl"))) {
            return "UTF-8";
        }
        return null;
    }

    private void showCustomView(View view, WebChromeClient.CustomViewCallback callback) {
        if (customView != null) {
            callback.onCustomViewHidden();
            return;
        }

        customView = view;
        customViewCallback = callback;
        root.addView(customView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        webView.setVisibility(View.GONE);
        enterImmersiveMode();
    }

    private void hideCustomView() {
        if (customView == null) {
            return;
        }

        root.removeView(customView);
        customView = null;
        webView.setVisibility(View.VISIBLE);
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
        enterImmersiveMode();
    }

    private String openExternalPlayer(String url, String title, String preferredPackage) {
        String streamUrl = url == null ? "" : url.trim();
        if (streamUrl.isEmpty()) {
            return "EMPTY_URL";
        }

        try {
            Uri streamUri = Uri.parse(streamUrl);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(streamUri, "video/*");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            intent.putExtra("title", title == null ? getString(R.string.app_name) : title);

            String packageName = preferredPackage == null ? "" : preferredPackage.trim();
            if (!packageName.isEmpty()) {
                intent.setPackage(packageName);
            }

            runOnUiThread(() -> {
                try {
                    startActivity(intent);
                } catch (ActivityNotFoundException firstError) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_VIEW);
                        fallback.setDataAndType(streamUri, "video/*");
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        fallback.putExtra("title", title == null ? getString(R.string.app_name) : title);
                        startActivity(Intent.createChooser(fallback, "Pilih Player"));
                    } catch (ActivityNotFoundException secondError) {
                        Toast.makeText(this, "Player luar tidak ditemukan", Toast.LENGTH_SHORT).show();
                    }
                }
            });
            return "OK";
        } catch (Exception error) {
            return "ERROR";
        }
    }

    private void openExternalUrl(String url) {
        if (url == null || url.isEmpty()) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            runOnUiThread(() -> {
                try {
                    startActivity(i);
                } catch (ActivityNotFoundException nf) { /* silent */ }
            });
        } catch (Exception ignored) {}
    }

    // ====== Auto-update: download APK + launch Package Installer ======

    private File getUpdatesDir() {
        File dir = new File(getExternalFilesDir(null), "updates");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private String downloadAndInstall(String url, String filenameHint) {
        if (url == null || url.isEmpty()) return "EMPTY_URL";
        runOnUiThread(() -> {
            try {
                // Cancel previous download if any
                if (currentDownloadId != -1) {
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        try { dm.remove(currentDownloadId); } catch (Exception ignored) {}
                    }
                }

                // Cleanup old APK files in updates dir
                File dir = getUpdatesDir();
                File[] old = dir.listFiles();
                if (old != null) {
                    for (File f : old) {
                        try { f.delete(); } catch (Exception ignored) {}
                    }
                }

                String fileName = filenameHint;
                if (fileName == null || fileName.trim().isEmpty()) {
                    fileName = "yoyong-update.apk";
                }
                if (!fileName.toLowerCase(Locale.US).endsWith(".apk")) {
                    fileName += ".apk";
                }

                File targetFile = new File(dir, fileName);
                if (targetFile.exists()) {
                    try { targetFile.delete(); } catch (Exception ignored) {}
                }

                Uri downloadUri = Uri.parse(url);
                DownloadManager.Request req = new DownloadManager.Request(downloadUri);
                req.setTitle("Yoyong Masamba TV — Update");
                req.setDescription("Mengunduh versi terbaru…");
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
                req.setAllowedOverMetered(true);
                req.setAllowedOverRoaming(true);
                req.setMimeType("application/vnd.android.package-archive");
                req.setDestinationUri(Uri.fromFile(targetFile));
                // Attach cookies / UA
                String ua = webView != null ? webView.getSettings().getUserAgentString() : null;
                if (ua != null && !ua.isEmpty()) req.addRequestHeader("User-Agent", ua);

                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm == null) {
                    Toast.makeText(this, "DownloadManager tidak tersedia", Toast.LENGTH_SHORT).show();
                    return;
                }

                ensureDownloadReceiver();
                currentDownloadId = dm.enqueue(req);
                Toast.makeText(this, "Mengunduh update…", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Gagal memulai unduhan", Toast.LENGTH_SHORT).show();
            }
        });
        return "OK";
    }

    private void ensureDownloadReceiver() {
        if (downloadReceiver != null) return;
        downloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (id == -1 || id != currentDownloadId) return;

                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm == null) return;
                DownloadManager.Query query = new DownloadManager.Query().setFilterById(id);
                Cursor c = null;
                try {
                    c = dm.query(query);
                    if (c != null && c.moveToFirst()) {
                        int statusCol = c.getColumnIndex(DownloadManager.COLUMN_STATUS);
                        int uriCol = c.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
                        int status = statusCol >= 0 ? c.getInt(statusCol) : DownloadManager.STATUS_FAILED;
                        String localUri = uriCol >= 0 ? c.getString(uriCol) : null;
                        if (status == DownloadManager.STATUS_SUCCESSFUL && localUri != null) {
                            launchPackageInstaller(Uri.parse(localUri));
                        } else {
                            Toast.makeText(MainActivity.this, "Unduhan gagal", Toast.LENGTH_SHORT).show();
                        }
                    }
                } catch (Exception ignored) {
                } finally {
                    if (c != null) try { c.close(); } catch (Exception ignored) {}
                }
            }
        };
        IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(downloadReceiver, f, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(downloadReceiver, f);
        }
    }

    private void launchPackageInstaller(Uri localFileUri) {
        try {
            File apkFile;
            if ("file".equalsIgnoreCase(localFileUri.getScheme())) {
                apkFile = new File(localFileUri.getPath());
            } else {
                apkFile = new File(localFileUri.toString());
            }

            // For Android N+ wrap with FileProvider so the package installer can read it
            Uri contentUri = FileProvider.getUriForFile(
                    this,
                    getPackageName() + ".fileprovider",
                    apkFile
            );

            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(contentUri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(install);
        } catch (Exception e) {
            Toast.makeText(this, "Gagal membuka installer: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private final class IptvWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme();
            if (ASSET_HOST.equalsIgnoreCase(uri.getHost())) {
                return serveAsset(uri);
            }
            if (isDirectImage(uri)) {
                return null;
            }
            if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                return proxyNetwork(request);
            }
            return null;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            if (isExtensionUtilityPage(url)) {
                view.evaluateJavascript(SETTINGS_CLOSE_FIX_SCRIPT, null);
            }
        }
    }

    private boolean isDirectImage(Uri uri) {
        String path = uri.getPath();
        if (path == null) {
            return false;
        }

        String lower = path.toLowerCase(Locale.US);
        return lower.endsWith(".png")
                || lower.endsWith(".jpg")
                || lower.endsWith(".jpeg")
                || lower.endsWith(".gif")
                || lower.endsWith(".webp")
                || lower.endsWith(".svg");
    }

    private final class IptvChromeClient extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            showCustomView(view, callback);
        }

        @Override
        public void onHideCustomView() {
            hideCustomView();
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> {
                for (String resource : request.getResources()) {
                    if (PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID.equals(resource)) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID});
                        return;
                    }
                }
                if (checkSelfPermission(Manifest.permission.INTERNET) == PackageManager.PERMISSION_GRANTED) {
                    request.deny();
                } else {
                    request.deny();
                }
            });
        }
    }

    private final class AndroidBridge {
        @JavascriptInterface
        public String openExternalPlayer(String url, String title, String preferredPackage) {
            return MainActivity.this.openExternalPlayer(url, title, preferredPackage);
        }

        @JavascriptInterface
        public String playNativePlayer(String url, String title, String headersJson) {
            return MainActivity.this.playNativePlayer(url, title, headersJson);
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            MainActivity.this.openExternalUrl(url);
        }

        @JavascriptInterface
        public String downloadAndInstall(String url, String filenameHint) {
            return MainActivity.this.downloadAndInstall(url, filenameHint);
        }

        @JavascriptInterface
        public String getWorkerBaseUrl() {
            return BuildConfig.WORKER_BASE_URL == null ? "" : BuildConfig.WORKER_BASE_URL;
        }

        @JavascriptInterface
        public int getVersionCode() {
            return BuildConfig.VERSION_CODE;
        }

        @JavascriptInterface
        public String getVersionName() {
            return BuildConfig.VERSION_NAME == null ? "" : BuildConfig.VERSION_NAME;
        }

        @JavascriptInterface
        public void setRequestHeaders(String json) {
            Map<String, String> parsed = parseRequestHeaders(json);
            synchronized (injectedRequestHeaders) {
                injectedRequestHeaders.clear();
                injectedRequestHeaders.putAll(parsed);
            }
        }
    }

    private static final class DisconnectingInputStream extends FilterInputStream {
        private final HttpURLConnection connection;

        DisconnectingInputStream(InputStream inputStream, HttpURLConnection connection) {
            super(inputStream);
            this.connection = connection;
        }

        @Override
        public void close() throws IOException {
            try {
                super.close();
            } finally {
                connection.disconnect();
            }
        }
    }
}
