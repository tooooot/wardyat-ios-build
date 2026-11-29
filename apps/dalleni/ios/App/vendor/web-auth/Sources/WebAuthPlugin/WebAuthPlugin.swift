import Foundation
import Capacitor
import AuthenticationServices

/// نافذة دخول داخل التطبيق (نافذة النظام الآمنة) تُغلق نفسها عند العودة إلى مخطط التطبيق.
@objc(WebAuthPlugin)
public class WebAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "WebAuthPlugin"
    public let jsName = "WebAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]
    private var session: ASWebAuthenticationSession?

    @objc func open(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw) else { call.reject("bad-url"); return }
        let scheme = call.getString("scheme") ?? "dalleni"
        DispatchQueue.main.async {
            let s = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] _, error in
                self?.session = nil
                if let e = error as NSError? {
                    if e.code == ASWebAuthenticationSessionError.canceledLogin.rawValue { call.resolve(["cancelled": true]) }
                    else { call.reject("err-\(e.code)") }
                    return
                }
                call.resolve([:])
            }
            s.presentationContextProvider = self
            self.session = s
            if !s.start() { self.session = nil; call.reject("not-started") }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return self.bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
