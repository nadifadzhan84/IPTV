import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var appState: AppState

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let url = appState.startURL {
                PlayerWebView(url: url, server: appState.server)
                    .ignoresSafeArea()
            } else {
                VStack(spacing: 14) {
                    ProgressView()
                        .progressViewStyle(.circular)

                    Text(appState.startupError ?? "Memuat Yoyong Masamba TV...")
                        .foregroundColor(.white)
                        .font(.headline)
                }
                .padding()
            }
        }
    }
}
