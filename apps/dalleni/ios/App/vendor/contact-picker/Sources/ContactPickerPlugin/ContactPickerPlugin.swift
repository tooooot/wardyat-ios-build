import Foundation
import Capacitor
import ContactsUI

/// اختيار جهة اتصال واحدة بمنتقي النظام: لا يطلب إذن جهات الاتصال (المنتقي يعمل خارج التطبيق ويسلّم العنصر المختار فقط).
@objc(ContactPickerPlugin)
public class ContactPickerPlugin: CAPPlugin, CAPBridgedPlugin, CNContactPickerDelegate {
    public let identifier = "ContactPickerPlugin"
    public let jsName = "ContactPicker"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise)
    ]
    private var callId: String?

    @objc func pick(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.bridge?.saveCall(call)
            self.callId = call.callbackId
            let picker = CNContactPickerViewController()
            picker.delegate = self
            picker.predicateForEnablingContact = NSPredicate(format: "phoneNumbers.@count > 0")
            self.bridge?.viewController?.present(picker, animated: true)
        }
    }

    public func contactPicker(_ picker: CNContactPickerViewController, didSelect contact: CNContact) {
        let name = [contact.givenName, contact.familyName].filter { !$0.isEmpty }.joined(separator: " ")
        finish(["name": name, "phone": contact.phoneNumbers.first?.value.stringValue ?? ""])
    }

    public func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        finish([:])
    }

    private func finish(_ result: [String: Any]) {
        guard let id = callId, let call = bridge?.savedCall(withID: id) else { return }
        call.resolve(result)
        bridge?.releaseCall(call)
        callId = nil
    }
}
