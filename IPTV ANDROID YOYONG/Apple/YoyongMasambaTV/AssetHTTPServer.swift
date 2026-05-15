import Foundation
import Network

final class AssetHTTPServer {
    enum ServerError: LocalizedError {
        case assetsMissing
        case portUnavailable

        var errorDescription: String? {
            switch self {
            case .assetsMissing:
                return "Folder asset IPTV tidak ditemukan di bundle aplikasi."
            case .portUnavailable:
                return "Port local server tidak tersedia."
            }
        }
    }

    private let queue = DispatchQueue(label: "com.yoyongmasamba.tv.asset-server")
    private var listener: NWListener?
    private var baseURL: URL?
    private var requestHeaders: [String: String] = [:]

    func start(completion: @escaping (Result<URL, Error>) -> Void) {
        queue.async {
            if let baseURL = self.baseURL {
                completion(.success(baseURL))
                return
            }

            guard let assetRoot = self.assetRoot else {
                completion(.failure(ServerError.assetsMissing))
                return
            }

            do {
                let listener = try NWListener(using: .tcp, on: .any)
                self.listener = listener
                listener.newConnectionHandler = { [weak self] connection in
                    self?.handle(connection: connection, assetRoot: assetRoot)
                }
                listener.stateUpdateHandler = { [weak self] state in
                    guard let self else { return }
                    if case .ready = state, let port = listener.port {
                        let url = URL(string: "http://127.0.0.1:\(port.rawValue)/")!
                        self.baseURL = url
                        completion(.success(url))
                    }
                }
                listener.start(queue: self.queue)
            } catch {
                completion(.failure(error))
            }
        }
    }

    func setRequestHeaders(json: String) {
        queue.async {
            guard let data = json.data(using: .utf8) else {
                self.requestHeaders = [:]
                return
            }

            if let items = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
                self.requestHeaders = items.reduce(into: [:]) { output, item in
                    if let key = item["header"] as? String,
                       let value = item["value"] as? String,
                       !key.isEmpty,
                       !value.isEmpty {
                        output[key] = value
                    }
                }
                return
            }

            if let items = try? JSONSerialization.jsonObject(with: data) as? [String: String] {
                self.requestHeaders = items
                return
            }

            self.requestHeaders = [:]
        }
    }

    private var assetRoot: URL? {
        if let url = Bundle.main.resourceURL?.appendingPathComponent("assets", isDirectory: true),
           FileManager.default.fileExists(atPath: url.path) {
            return url
        }

        if let url = Bundle.main.url(forResource: "player", withExtension: "html", subdirectory: "assets/iptv") {
            return url.deletingLastPathComponent().deletingLastPathComponent()
        }

        return nil
    }

    private func handle(connection: NWConnection, assetRoot: URL) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] data, _, _, _ in
            guard let self, let data, !data.isEmpty else {
                connection.cancel()
                return
            }

            self.respond(to: data, on: connection, assetRoot: assetRoot)
        }
    }

    private func respond(to data: Data, on connection: NWConnection, assetRoot: URL) {
        guard let requestText = String(data: data, encoding: .utf8),
              let requestLine = requestText.components(separatedBy: "\r\n").first else {
            send(status: 400, reason: "Bad Request", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        let parts = requestLine.split(separator: " ")
        guard parts.count >= 2 else {
            send(status: 400, reason: "Bad Request", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        let method = String(parts[0]).uppercased()
        let rawTarget = String(parts[1])
        guard method == "GET" || method == "HEAD" || method == "OPTIONS" else {
            send(status: 405, reason: "Method Not Allowed", body: Data(), contentType: "text/plain", on: connection)
            return
        }
        if method == "OPTIONS" {
            send(status: 204, reason: "No Content", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        guard let target = URLComponents(string: rawTarget) else {
            send(status: 400, reason: "Bad Request", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        if target.path.hasPrefix("/__proxy__/") {
            proxy(target: target, method: method, on: connection)
            return
        }

        serveAsset(target: target, method: method, assetRoot: assetRoot, on: connection)
    }

    private func serveAsset(target: URLComponents, method: String, assetRoot: URL, on connection: NWConnection) {
        var path = target.percentEncodedPath
        if path == "/" || path.isEmpty {
            path = "/iptv/player.html"
        }

        guard let decodedPath = path.removingPercentEncoding, !decodedPath.contains("..") else {
            send(status: 403, reason: "Forbidden", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        let cleanPath = decodedPath.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let fileURL = assetRoot.appendingPathComponent(cleanPath)
        guard FileManager.default.fileExists(atPath: fileURL.path), let data = try? Data(contentsOf: fileURL) else {
            send(status: 404, reason: "Not Found", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        var body = data
        var contentType = mimeType(for: fileURL.path)
        if let baseURL, cleanPath == "android/brand.js" || cleanPath == "android/chrome-shim.js",
           var script = String(data: data, encoding: .utf8) {
            script = script.replacingOccurrences(of: "https://appassets.androidplatform.net/", with: baseURL.absoluteString)
            body = Data(script.utf8)
            contentType = "application/javascript; charset=utf-8"
        }

        send(
            status: 200,
            reason: "OK",
            body: method == "HEAD" ? Data() : body,
            contentType: contentType,
            on: connection
        )
    }

    private func proxy(target: URLComponents, method: String, on connection: NWConnection) {
        let prefix = "/__proxy__/"
        let encoded = String(target.percentEncodedPath.dropFirst(prefix.count))
        var pieces = encoded.split(separator: "/", maxSplits: 2, omittingEmptySubsequences: false)
        guard pieces.count >= 2 else {
            send(status: 400, reason: "Bad Proxy URL", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        let scheme = String(pieces.removeFirst())
        let host = String(pieces.removeFirst())
        let path = pieces.first.map(String.init) ?? ""
        let query = target.percentEncodedQuery.map { "?\($0)" } ?? ""
        guard (scheme == "http" || scheme == "https"),
              let url = URL(string: "\(scheme)://\(host)/\(path)\(query)") else {
            send(status: 400, reason: "Bad Proxy URL", body: Data(), contentType: "text/plain", on: connection)
            return
        }

        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: 20)
        request.httpMethod = method
        for (key, value) in requestHeaders where !skipHeader(key) {
            request.setValue(value, forHTTPHeaderField: key)
        }

        URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
            guard let self else { return }
            let http = response as? HTTPURLResponse
            let status = http?.statusCode ?? 502
            let contentType = http?.value(forHTTPHeaderField: "Content-Type") ?? self.mimeType(for: url.path)
            self.send(
                status: status,
                reason: HTTPURLResponse.localizedString(forStatusCode: status),
                body: method == "HEAD" ? Data() : (data ?? Data()),
                contentType: contentType,
                on: connection
            )
        }.resume()
    }

    private func send(status: Int, reason: String, body: Data, contentType: String, on connection: NWConnection) {
        var headers = [
            "HTTP/1.1 \(status) \(reason)",
            "Content-Type: \(contentType)",
            "Content-Length: \(body.count)",
            "Access-Control-Allow-Origin: *",
            "Access-Control-Allow-Methods: GET, HEAD, OPTIONS",
            "Access-Control-Allow-Headers: *",
            "Connection: close"
        ].joined(separator: "\r\n")
        headers += "\r\n\r\n"

        var payload = Data(headers.utf8)
        payload.append(body)
        connection.send(content: payload, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    private func mimeType(for path: String) -> String {
        let lower = path.lowercased()
        if lower.hasSuffix(".html") { return "text/html; charset=utf-8" }
        if lower.hasSuffix(".js") { return "application/javascript; charset=utf-8" }
        if lower.hasSuffix(".css") { return "text/css; charset=utf-8" }
        if lower.hasSuffix(".json") { return "application/json; charset=utf-8" }
        if lower.hasSuffix(".m3u") { return "audio/x-mpegurl; charset=utf-8" }
        if lower.hasSuffix(".m3u8") { return "application/vnd.apple.mpegurl" }
        if lower.hasSuffix(".mpd") { return "application/dash+xml" }
        if lower.hasSuffix(".ts") { return "video/mp2t" }
        if lower.hasSuffix(".mp4") { return "video/mp4" }
        if lower.hasSuffix(".webm") { return "video/webm" }
        if lower.hasSuffix(".png") { return "image/png" }
        if lower.hasSuffix(".jpg") || lower.hasSuffix(".jpeg") { return "image/jpeg" }
        if lower.hasSuffix(".gif") { return "image/gif" }
        if lower.hasSuffix(".svg") { return "image/svg+xml" }
        if lower.hasSuffix(".webp") { return "image/webp" }
        if lower.hasSuffix(".woff2") { return "font/woff2" }
        if lower.hasSuffix(".ttf") { return "font/ttf" }
        return "application/octet-stream"
    }

    private func skipHeader(_ key: String) -> Bool {
        let lower = key.lowercased()
        return lower == "host" || lower == "connection" || lower == "content-length" || lower == "accept-encoding"
    }
}
