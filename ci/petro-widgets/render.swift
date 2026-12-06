import SwiftUI
import UIKit

/// يرسم أدوات بترو ببيانات تجريبية إلى PNG داخل محاكي آيفون
@MainActor func renderAll() {
    let cal = Store.gregorian
    let now = cal.date(bySettingHour: 12, minute: 0, second: 0, of: Date())!
    let islamic = Calendar(identifier: .islamicUmmAlQura)
    let pattern = Array("mmmmmmmoooaaaaaaaoonnnnnnnooo")
    var days: [String] = [], cells: [String] = []
    for i in -400...400 {
        let d = cal.date(byAdding: .day, value: i, to: now)!
        let t = pattern[((i + 4) % pattern.count + pattern.count) % pattern.count]
        let h = islamic.dateComponents([.day, .month, .year], from: d)
        var rec = "\(Store.key(d)),\(t),\(h.day!),\(h.month!),\(h.year!)"
        if i == 2 { rec += ",4,0,0," } else if i == -3 { rec += ",0,1,0," } else if i == 5 { rec += ",0,0,0,EC4899:A855F7" } else if i == -6 { rec += ",0,0,1," }
        cells.append(rec)
        days.append("\(Store.key(d)),\(t),5,7,o,3")
    }
    let s = cal.date(byAdding: .day, value: 3, to: now)!, k = cal.date(byAdding: .day, value: 1, to: now)!
    SharedKeychain.preview = ["data": "v1;" + days.joined(separator: ";"), "cal": "c1;" + cells.joined(separator: ";"),
                              "top": "t1;s=\(Store.key(s));k=\(Store.key(k))", "theme": "petro"]
    let theme = Theme.by("petro")
    let entry = DayEntry(date: now)
    let shift = ShiftWidgetView(entry: entry)
    let today = Store.shiftDays()[Store.key(now)]
    let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    func save<V: View>(_ name: String, _ w: CGFloat, _ h: CGFloat, _ v: V, _ bg: Color = .white, _ pad: CGFloat = 16) {
        let r = ImageRenderer(content: v.padding(pad).frame(width: w, height: h).background(bg).environment(\.layoutDirection, .rightToLeft))
        r.scale = 3
        if let d = r.uiImage?.pngData() { try? d.write(to: docs.appendingPathComponent(name + ".png")) }
    }
    save("shift-medium", 364, 170, shift.medium(theme, today, [:]))
    save("lock", 172, 76, shift.lockWeek(theme, today).foregroundColor(.white), .black, 4)
    save("calendar", 364, 382, CalendarWidgetView(entry: entry, offsetOverride: 0).content(theme))
    save("calendar-next", 364, 382, CalendarWidgetView(entry: entry, offsetOverride: 1).content(theme))
    save("calendar-small-phone", 329, 345, CalendarWidgetView(entry: entry, offsetOverride: 0).content(theme))
    save("shift-small-phone", 329, 155, shift.medium(theme, today, [:]))
}

@main struct RenderApp: App {
    var body: some Scene {
        WindowGroup { Text("render").task { renderAll(); print("RENDER-DONE"); exit(0) } }
    }
}
