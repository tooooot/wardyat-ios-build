import SwiftUI
import AuthenticationServices
import StoreKit

// App Clip «معلم»: يستلم رابط الدعوة (moallem.wardyat.net/l/<رمز>)، يدخل صاحبها بـApple ببصمة الوجه فيرتبط، ثم يعرض تثبيت التطبيق.
private let API = "https://moallem.wardyat.net"
private let APP_ID = "6822828381"

@main
struct DalleniClipApp: App {
    @StateObject private var model = InviteModel()
    var body: some Scene {
        WindowGroup {
            ContentView(model: model)
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { a in if let u = a.webpageURL { model.handle(u) } }
                .onOpenURL { model.handle($0) }
        }
    }
}

struct Invite: Decodable { let name: String; let by: String; let type: String; let bound: Bool; let state: String; let nonce: String }

@MainActor
final class InviteModel: ObservableObject {
    enum Phase { case waiting, ready, sending, done, invalid }
    @Published var phase: Phase = .waiting
    @Published var invite: Invite?
    @Published var error = ""
    private var token = ""

    func handle(_ url: URL) {
        // رابطنا /l/<رمز>، أو رابط Apple الافتراضي ?token=<رمز>
        var t = url.pathComponents.count >= 3 && url.pathComponents[1] == "l" ? url.pathComponents[2] : ""
        if t.isEmpty { t = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "token" }?.value ?? "" }
        guard t.range(of: "^[a-f0-9]{32}$", options: .regularExpression) != nil else { phase = .invalid; return }
        token = t
        Task { await load() }
    }

    func load() async {
        do {
            let (data, resp) = try await URLSession.shared.data(from: URL(string: "\(API)/api/link/clip?token=\(token)")!)
            guard (resp as? HTTPURLResponse)?.statusCode == 200 else { phase = .invalid; return }
            invite = try JSONDecoder().decode(Invite.self, from: data)
            phase = invite?.bound == true ? .done : .ready
        } catch { phase = .invalid }
    }

    func finish(_ result: Result<ASAuthorization, Error>) {
        guard case .success(let auth) = result, let c = auth.credential as? ASAuthorizationAppleIDCredential,
              let data = c.identityToken, let idToken = String(data: data, encoding: .utf8), let inv = invite else { return }
        var body: [String: String] = ["state": inv.state, "id_token": idToken]
        let name = [c.fullName?.givenName, c.fullName?.familyName].compactMap { $0 }
        if !name.isEmpty, let j = try? JSONSerialization.data(withJSONObject: ["name": ["firstName": name.first ?? "", "lastName": name.count > 1 ? name[1] : ""]]) {
            body["user"] = String(data: j, encoding: .utf8)
        }
        phase = .sending
        Task {
            var req = URLRequest(url: URL(string: "\(API)/auth/apple/callback")!)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: body)
            let r = try? await URLSession.shared.data(for: req)
            if (r?.1 as? HTTPURLResponse)?.statusCode == 200 { phase = .done; return }
            let msg = r.flatMap { try? JSONSerialization.jsonObject(with: $0.0) as? [String: Any] }?["error"] as? String
            error = msg ?? "تعذّر الاتصال. حاول ثانية."
            await load()
        }
    }
}

struct ContentView: View {
    @ObservedObject var model: InviteModel
    @State private var overlay = false

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            Text("معلم").font(.largeTitle.bold())
            switch model.phase {
            case .waiting, .sending:
                ProgressView()
            case .ready:
                Text("أهلاً \(model.invite?.name ?? "")").font(.title2)
                Text("دعاك \(model.invite?.by ?? "")").foregroundColor(.secondary)
                SignInWithAppleButton(.continue, onRequest: { r in
                    r.requestedScopes = [.fullName, .email]
                    r.nonce = model.invite?.nonce
                }, onCompletion: { model.finish($0) })
                    .frame(height: 52)
                if !model.error.isEmpty { Text(model.error).foregroundColor(.red).multilineTextAlignment(.center) }
            case .done:
                Image(systemName: "checkmark.circle.fill").font(.system(size: 56)).foregroundColor(.green)
                Text("تم ربط حسابك").font(.title2)
                Button("تثبيت معلم") { overlay = true }.buttonStyle(.borderedProminent).controlSize(.large)
                    .onAppear { overlay = true }
            case .invalid:
                Text("الدعوة غير صالحة").font(.title3)
                Text("اطلب رابطاً جديداً ممن دعاك.").foregroundColor(.secondary)
            }
            Spacer()
        }
        .padding(24)
        .environment(\.layoutDirection, .rightToLeft)
        .appStoreOverlay(isPresented: $overlay) { SKOverlay.AppClipConfiguration(position: .bottom) }
    }
}
