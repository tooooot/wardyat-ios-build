import SwiftUI
import UIKit

// App Clip «ثبات»: يستلم رابط الدعوة (thabat.wardyat.net/i/<رمز>)، يعرض اسم المدعو، ويسجّل دعوته على الخادم بمعرّف المورّد
// (identifierForVendor) المشترك مع التطبيق الكامل، فيتعرّف التطبيق عليه بدقة عند أول تشغيل بعد التثبيت.
private let API = "https://thabat.wardyat.net"
private let INSTALL_URL = URL(string: "https://apps.apple.com/app/id6829158245")!   // App Store (لا روابط TestFlight في نسخة المتجر)

@main
struct ThabatClipApp: App {
    @StateObject private var model = InviteModel()
    var body: some Scene {
        WindowGroup {
            ContentView(model: model)
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    if let url = activity.webpageURL { model.handle(url) }
                }
                .onOpenURL { model.handle($0) }
        }
    }
}

final class InviteModel: ObservableObject {
    enum Phase { case waiting, ready, claimed, invalid }
    @Published var phase: Phase = .waiting
    @Published var kid: String = ""

    func handle(_ url: URL) {
        let parts = url.path.split(separator: "/").map(String.init)
        guard parts.count >= 2, parts[0] == "i", parts[1].range(of: "^[A-Za-z0-9_-]{6,64}$", options: .regularExpression) != nil else { return }
        let token = parts[1]
        Task {
            do {
                let (data, resp) = try await URLSession.shared.data(from: URL(string: "\(API)/api/v2/invites/\(token)")!)
                guard (resp as? HTTPURLResponse)?.statusCode == 200,
                      let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let name = obj["kid"] as? String else {
                    await MainActor.run { self.phase = .invalid }; return
                }
                let claimed = (obj["claimed"] as? Bool) ?? false
                await MainActor.run { self.kid = name; self.phase = claimed ? .claimed : .ready }
                if claimed { return }
                var req = URLRequest(url: URL(string: "\(API)/api/v2/invite-hint")!)
                req.httpMethod = "POST"
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                let vid = UIDevice.current.identifierForVendor?.uuidString ?? ""
                req.httpBody = try JSONSerialization.data(withJSONObject: ["token": token, "vid": vid, "fp": ["plat": "ios"]])
                _ = try? await URLSession.shared.data(for: req)
            } catch {
                await MainActor.run { self.phase = .invalid }
            }
        }
    }
}

struct ContentView: View {
    @ObservedObject var model: InviteModel
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            Image(systemName: "book.closed.fill").font(.system(size: 56)).foregroundColor(Color(red: 0.78, green: 0.59, blue: 0.18))
            Text("ثبات").font(.largeTitle.bold())
            switch model.phase {
            case .waiting:
                ProgressView()
            case .ready:
                Text("مرحباً \(model.kid)").font(.title2)
                Text("ثبّت التطبيق لتبدأ خطتك مع عائلتك. بعد التثبيت افتحه وسيتعرّف على دعوتك تلقائياً.").multilineTextAlignment(.center).foregroundColor(.secondary)
                Button(action: { openURL(INSTALL_URL) }) {
                    Text("ثبّت التطبيق").bold().frame(maxWidth: .infinity).padding().background(Color(red: 0.06, green: 0.24, blue: 0.2)).foregroundColor(.white).cornerRadius(14)
                }
            case .claimed:
                Text("هذه الدعوة استُخدمت من قبل").font(.title3)
                Text("إن كان حسابك مرتبطاً فافتح التطبيق مباشرة.").foregroundColor(.secondary)
                Button(action: { openURL(INSTALL_URL) }) { Text("ثبّت التطبيق").bold() }
            case .invalid:
                Text("الدعوة غير صالحة").font(.title3)
                Text("ربما أُلغيت أو انتهت. اطلب رابطاً جديداً ممن دعاك.").foregroundColor(.secondary)
            }
            Spacer()
        }
        .padding(24)
        .environment(\.layoutDirection, .rightToLeft)
    }
}
