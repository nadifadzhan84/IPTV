import SwiftUI
import UIKit
import WebKit

struct PlayerWebView: UIViewRepresentable {
    let url: URL
    let server: AssetHTTPServer

    func makeCoordinator() -> Coordinator {
        Coordinator(server: server)
    }

    func makeUIView(context: Context) -> WKWebView {
        let userContentController = WKUserContentController()
        userContentController.add(context.coordinator, name: "appleBridge")
        userContentController.addUserScript(WKUserScript(
            source: appleBridgeScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: false
        ))

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = userContentController
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.backgroundColor = .black
        webView.isOpaque = false
        webView.scrollView.backgroundColor = .black
        webView.scrollView.bounces = false
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "appleBridge")
        uiView.stopLoading()
        uiView.navigationDelegate = nil
        uiView.uiDelegate = nil
    }
}

final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let server: AssetHTTPServer

    init(server: AssetHTTPServer) {
        self.server = server
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "appleBridge",
              let body = message.body as? [String: Any],
              let command = body["cmd"] as? String else {
            return
        }

        if command == "setRequestHeaders", let json = body["json"] as? String {
            server.setRequestHeaders(json: json)
            return
        }

        if command == "openExternalPlayer", let rawURL = body["url"] as? String, let url = URL(string: rawURL) {
            UIApplication.shared.open(url)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil, let url = navigationAction.request.url {
            webView.load(URLRequest(url: url))
        }
        return nil
    }
}

private let appleBridgeScript = """
(function () {
  "use strict";

  function post(message) {
    try {
      window.webkit.messageHandlers.appleBridge.postMessage(message);
    } catch (error) {}
  }

  function proxyUrl(input) {
    try {
      var url = new URL(input, location.href);
      if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname !== location.hostname) {
        return location.origin + "/__proxy__/" + url.protocol.slice(0, -1) + "/" + url.host + url.pathname + url.search + url.hash;
      }
    } catch (error) {}
    return input;
  }

  var nativeFetch = window.fetch;
  window.fetch = function (input, init) {
    if (typeof input === "string") {
      input = proxyUrl(input);
    } else if (input && input.url) {
      input = new Request(proxyUrl(input.url), input);
    }
    return nativeFetch.call(this, input, init);
  };

  var nativeOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    arguments[1] = proxyUrl(url);
    return nativeOpen.apply(this, arguments);
  };

  window.AndroidBridge = window.AndroidBridge || {};
  window.AndroidBridge.setRequestHeaders = function (json) {
    post({ cmd: "setRequestHeaders", json: String(json || "[]") });
  };
  window.AndroidBridge.openExternalPlayer = function (url, title, preferredPackage) {
    post({ cmd: "openExternalPlayer", url: String(url || ""), title: String(title || ""), preferredPackage: String(preferredPackage || "") });
    return "OK";
  };
})();
"""
