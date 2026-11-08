import Foundation
import Capacitor
import AuthenticationServices

/// الدخول بـ Apple بنافذة النظام الأصلية داخل التطبيق (بلا متصفح ولا صفحة خارجية).
@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]
    private var callId: String?

    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.bridge?.saveCall(call)
            self.callId = call.callbackId
            let req = ASAuthorizationAppleIDProvider().createRequest()
            req.requestedScopes = [.fullName, .email]
            if let n = call.getString("nonce"), !n.isEmpty { req.nonce = n }
            let c = ASAuthorizationController(authorizationRequests: [req])
            c.delegate = self
            c.presentationContextProvider = self
            c.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return self.bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = cred.identityToken, let tok = String(data: data, encoding: .utf8) else {
            finish(error: "no-token"); return
        }
        var r: [String: Any] = ["id_token": tok]
        if let n = cred.fullName {
            let given = n.givenName ?? "", family = n.familyName ?? ""
            if !given.isEmpty || !family.isEmpty { r["given"] = given; r["family"] = family }
        }
        finish(result: r)
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let code = (error as NSError).code
        // 1001 = ألغى المستخدم النافذة
        finish(result: code == ASAuthorizationError.canceled.rawValue ? ["cancelled": true] : nil, error: code == ASAuthorizationError.canceled.rawValue ? nil : "err-\(code)")
    }

    private func finish(result: [String: Any]? = nil, error: String? = nil) {
        guard let id = callId, let call = bridge?.savedCall(withID: id) else { return }
        if let e = error { call.reject(e) } else { call.resolve(result ?? [:]) }
        bridge?.releaseCall(call)
        callId = nil
    }
}
