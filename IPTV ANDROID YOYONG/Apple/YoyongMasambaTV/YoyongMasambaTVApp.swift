import SwiftUI

@main
struct YoyongMasambaTVApp: App {
    @StateObject private var appState = AppState()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(appState)
                .onAppear {
                    appState.startServerIfNeeded()
                }
        }
    }
}

final class AppState: ObservableObject {
    @Published var startURL: URL?
    @Published var startupError: String?

    let server = AssetHTTPServer()
    private var didStartServer = false

    func startServerIfNeeded() {
        guard !didStartServer else { return }
        didStartServer = true

        server.start { [weak self] result in
            DispatchQueue.main.async {
                switch result {
                case .success(let baseURL):
                    var components = URLComponents(url: baseURL.appendingPathComponent("iptv/player.html"), resolvingAgainstBaseURL: false)
                    components?.fragment = baseURL.appendingPathComponent("IPTV INDONESIA.m3u").absoluteString
                    self?.startURL = components?.url
                case .failure(let error):
                    self?.startupError = error.localizedDescription
                }
            }
        }
    }
}
