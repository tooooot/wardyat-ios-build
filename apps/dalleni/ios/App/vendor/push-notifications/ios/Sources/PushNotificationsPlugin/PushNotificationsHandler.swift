import Capacitor
import UIKit
import UserNotifications

public class PushNotificationsHandler: NSObject, NotificationHandlerProtocol {
    public weak var plugin: CAPPlugin?
    var notificationRequestLookup = [String: JSObject]()

    public func requestPermissions(with completion: ((Bool, Error?) -> Void)? = nil) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, error in
            completion?(granted, error)
        }
    }

    public func checkPermissions(with completion: ((UNAuthorizationStatus) -> Void)? = nil) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            completion?(settings.authorizationStatus)
        }
    }

    public func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        let notificationData = makeNotificationRequestJSObject(notification.request)
        self.plugin?.notifyListeners("pushNotificationReceived", data: notificationData)

        if let options = notificationRequestLookup[notification.request.identifier] {
            let silent = options["silent"] as? Bool ?? false

            if silent {
                return UNNotificationPresentationOptions.init(rawValue: 0)
            }
        }

        if let optionsArray = self.plugin?.getConfig().getArray("presentationOptions") as? [String] {
            var presentationOptions = UNNotificationPresentationOptions.init()

            optionsArray.forEach { option in
                switch option {
                case "banner":
                    presentationOptions.insert(.banner)
                case "list":
                    presentationOptions.insert(.list)
                case "alert":
                    presentationOptions.insert(.banner)
                    presentationOptions.insert(.list)
                case "badge":
                    presentationOptions.insert(.badge)
                case "sound":
                    presentationOptions.insert(.sound)
                default:
                    print("Unrecogizned presentation option: \(option)")
                }
            }

            return presentationOptions
        }

        return []
    }

    // ── معلم: ملاحقة الفني (2026-12-10). أصناف ثابتة لكل درجة، والزر ينفّذ في الخلفية برمز الملاحقة دون فتح التطبيق
    static let chaseBase = "https://moallem.wardyat.net"
    static func registerChaseCategories() {
        func a(_ id: String, _ title: String, _ red: Bool = false) -> UNNotificationAction {
            UNNotificationAction(identifier: id, title: title, options: red ? [.destructive] : [])
        }
        func open(_ id: String, _ title: String) -> UNNotificationAction { UNNotificationAction(identifier: id, title: title, options: [.foreground]) }
        let cats: Set<UNNotificationCategory> = [
            UNNotificationCategory(identifier: "CHASE_WORKER", actions: [a("chase_enroute", "في الطريق"), a("chase_late15", "سأتأخر 15 دقيقة"), a("chase_cant", "لا أستطيع", true)], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "CHASE_OPEN", actions: [a("chase_take", "اقبل وتوجّه الآن"), a("chase_skip", "لا أستطيع", true)], intentIdentifiers: [], options: []),   // البدلاء: أقرب الفنيين بلا إذن المحل (2026-12-10)
            UNNotificationCategory(identifier: "CHASE_SHOP", actions: [a("chase_pick", "أرسل الفني المقترح"), open("chase_open", "اختر فنياً آخر"), a("chase_none", "ليس عندي فني", true)], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "CHASE_SUPERVISOR", actions: [a("chase_shop", "أرسله للمحل المقترح"), open("chase_open", "اختر محلاً آخر"), a("chase_none", "لا يوجد محل", true)], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "CHASE_OWNER", actions: [a("chase_sup", "سلّم المشرف المقترح"), open("chase_open", "اختر مشرفاً آخر"), a("chase_close", "أغلق واعتذر للعميل", true)], intentIdentifiers: [], options: []),
        ]
        UNUserNotificationCenter.current().getNotificationCategories { old in
            UNUserNotificationCenter.current().setNotificationCategories(old.filter { !$0.identifier.hasPrefix("CHASE_") }.union(cats))
        }
    }

    /// يعيد true إن كان الزر زر ملاحقة نُفّذ هنا
    func handleChase(_ response: UNNotificationResponse) -> Bool {
        let id = response.actionIdentifier
        guard id.hasPrefix("chase_"), id != "chase_open" else { return false }
        let info = response.notification.request.content.userInfo
        guard let t = info["t"] as? String else { return true }
        let a = String(id.dropFirst("chase_".count))
        var arg = ""
        if let s = info["btns"] as? String, let d = s.data(using: .utf8), let arr = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] {
            arg = (arr.first { ($0["id"] as? String) == a }?["arg"] as? String) ?? ""
        }
        var body: [String: Any] = ["t": t, "a": a]
        if !arg.isEmpty { body["arg"] = arg }
        guard let url = URL(string: PushNotificationsHandler.chaseBase + "/api/chase/act"), let payload = try? JSONSerialization.data(withJSONObject: body) else { return true }
        var req = URLRequest(url: url); req.httpMethod = "POST"; req.httpBody = payload; req.timeoutInterval = 20
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        var task: UIBackgroundTaskIdentifier = .invalid
        task = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(task) }
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            var msg = "تعذّر الاتصال، افتح التطبيق"
            if let data = data, let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                msg = (j["msg"] as? String) ?? (j["error"] as? String) ?? msg
            }
            let c = UNMutableNotificationContent(); c.title = "معلم"; c.body = msg
            UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "chase-result", content: c, trigger: nil)) { _ in
                DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(task) }
            }
        }.resume()
        return true
    }

    public func didReceive(response: UNNotificationResponse) {
        if handleChase(response) { return }
        var data = JSObject()

        let originalNotificationRequest = response.notification.request
        let actionId = response.actionIdentifier

        if actionId == UNNotificationDefaultActionIdentifier {
            data["actionId"] = "tap"
        } else if actionId == UNNotificationDismissActionIdentifier {
            data["actionId"] = "dismiss"
        } else {
            data["actionId"] = actionId
        }

        if let inputType = response as? UNTextInputNotificationResponse {
            data["inputValue"] = inputType.userText
        }

        data["notification"] = makeNotificationRequestJSObject(originalNotificationRequest)

        self.plugin?.notifyListeners("pushNotificationActionPerformed", data: data, retainUntilConsumed: true)

    }

    func makeNotificationRequestJSObject(_ request: UNNotificationRequest) -> JSObject {
        return [
            "id": request.identifier,
            "title": request.content.title,
            "subtitle": request.content.subtitle,
            "badge": request.content.badge ?? 1,
            "body": request.content.body,
            "data": JSTypes.coerceDictionaryToJSObject(request.content.userInfo) ?? [:]
        ]
    }
}
