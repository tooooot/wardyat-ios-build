import Foundation
import Capacitor
import WidgetKit
import Security
import UIKit
import ContactsUI

/// يستلم من الواجهة جدول الورديات والتقويم والثيم ويحفظها في App Group ليقرأها ويدجت الشاشة الرئيسية.
@objc(ShiftWidgetPlugin)
public class ShiftWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ShiftWidgetPlugin"
    public let jsName = "ShiftWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTheme", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takePendingDay", returnType: CAPPluginReturnPromise),
    ]

    private static var pendingDay: String?
    private static weak var instance: ShiftWidgetPlugin?
    public override func load() { ShiftWidgetPlugin.instance = self }

    /// ضغطة يوم من ويدجت التقويم (petro://day/yyyy-MM-dd): تُرسل للواجهة إن كانت حيّة، وتُحفظ للبدء البارد
    static func deliverDay(_ key: String) {
        guard key.range(of: "^\\d{4}-\\d{2}-\\d{2}$", options: .regularExpression) != nil else { return }
        if let i = instance { i.notifyListeners("widgetDay", data: ["day": key]); pendingDay = nil } else { pendingDay = key }
    }

    @objc func takePendingDay(_ call: CAPPluginCall) {
        let d = ShiftWidgetPlugin.pendingDay
        ShiftWidgetPlugin.pendingDay = nil
        call.resolve(d.map { ["day": $0] } ?? [:])
    }

    private var group: String? { Bundle.main.object(forInfoDictionaryKey: "KeychainGroup") as? String }

    /// يحفظ في Keychain مشترك مع ويدجت الشاشة الرئيسية
    private func save(_ key: String, _ value: String) -> Bool {
        guard let g = group else { return false }
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "petro.widget",
            kSecAttrAccount as String: key,
            kSecAttrAccessGroup as String: g,
        ]
        SecItemDelete(base as CFDictionary)
        var add = base
        add[kSecValueData as String] = Data(value.utf8)
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
    }
    private let themes = ["petro", "dark", "ocean", "sunset", "glass"]

    @objc func update(_ call: CAPPluginCall) {
        guard let data = call.getString("data"), data.hasPrefix("v1;"), data.count <= 20000 else {
            call.reject("invalid data"); return
        }
        let cal = call.getString("cal")
        if let c = cal, !(c.hasPrefix("c1;") && c.count <= 60000) { call.reject("invalid data"); return }
        guard save("data", data) else { call.reject("keychain unavailable"); return }
        if let c = cal { _ = save("cal", c) }
        if let top = call.getString("top"), top.hasPrefix("t1;"), top.count <= 2000 { _ = save("top", top) }
        if let t = call.getString("theme"), themes.contains(t) { _ = save("theme", t) }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func setTheme(_ call: CAPPluginCall) {
        guard let t = call.getString("theme"), themes.contains(t) else { call.reject("invalid theme"); return }
        guard save("theme", t) else { call.reject("keychain unavailable"); return }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}

/// منتقي جهات الاتصال (بلا إذن: منتقي النظام يعيد الجهة المختارة فقط) + استلام رابط الدعوة petro://invite/<token>
@objc(ContactPickPlugin)
public class ContactPickPlugin: CAPPlugin, CAPBridgedPlugin, CNContactPickerDelegate {
    public let identifier = "ContactPickPlugin"
    public let jsName = "ContactPick"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takePendingInvite", returnType: CAPPluginReturnPromise),
    ]
    private static var pendingInvite: String?
    private static weak var instance: ContactPickPlugin?
    private var pickCall: CAPPluginCall?
    public override func load() { ContactPickPlugin.instance = self }

    static func deliverInvite(_ token: String) {
        guard token.range(of: "^[0-9a-f]{64}$", options: .regularExpression) != nil else { return }
        if let i = instance { i.notifyListeners("invite", data: ["token": token]); pendingInvite = nil } else { pendingInvite = token }
    }

    @objc func takePendingInvite(_ call: CAPPluginCall) {
        let t = ContactPickPlugin.pendingInvite
        ContactPickPlugin.pendingInvite = nil
        call.resolve(t.map { ["token": $0] } ?? [:])
    }

    @objc func pick(_ call: CAPPluginCall) {
        pickCall = call
        DispatchQueue.main.async {
            let vc = CNContactPickerViewController()
            vc.delegate = self
            vc.displayedPropertyKeys = [CNContactPhoneNumbersKey]
            self.bridge?.viewController?.present(vc, animated: true)
        }
    }

    public func contactPicker(_ picker: CNContactPickerViewController, didSelect contactProperty: CNContactProperty) {
        let c = contactProperty.contact
        let phone = (contactProperty.value as? CNPhoneNumber)?.stringValue ?? ""
        let name = CNContactFormatter.string(from: c, style: .fullName) ?? ""
        pickCall?.resolve(["name": name, "phone": phone]); pickCall = nil
    }

    public func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        pickCall?.resolve([:]); pickCall = nil
    }
}
