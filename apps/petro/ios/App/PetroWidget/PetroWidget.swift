import WidgetKit
import SwiftUI
import AppIntents
import CoreText
import UIKit

// MARK: - البيانات المشتركة (App Group) — نفس صيغة أندرويد: "v1;..." للوردية و"c1;..." للتقويم

/// قراءة من Keychain مشترك بين التطبيق والويدجت (لا يحتاج App Group ولا تسجيلاً في بوابة Apple).
enum SharedKeychain {
    static var group: String? { Bundle.main.object(forInfoDictionaryKey: "KeychainGroup") as? String }

    /// للتصوير الآلي فقط: بيانات تجريبية بدل Keychain
    static var preview: [String: String]?

    static func get(_ key: String) -> String? {
        if let p = preview { return p[key] }
        guard let g = group else { return nil }
        let q: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "petro.widget",
            kSecAttrAccount as String: key,
            kSecAttrAccessGroup as String: g,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
}

enum Store {

    static let gregorian: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.firstWeekday = 1 // الأحد
        c.timeZone = TimeZone.current
        return c
    }()

    static func key(_ d: Date) -> String {
        let f = DateFormatter()
        f.calendar = gregorian
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone.current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: d)
    }

    struct ShiftDay { let type: Character; let day: Int; let len: Int; let nextType: Character; let nextLen: Int }

    static func shiftDays() -> [String: ShiftDay] {
        guard let raw = SharedKeychain.get("data"), raw.hasPrefix("v1;") else { return [:] }
        var out: [String: ShiftDay] = [:]
        for rec in raw.dropFirst(3).split(separator: ";") {
            let f = rec.split(separator: ",", omittingEmptySubsequences: false).map(String.init)
            guard f.count == 6, let t = f[1].first, let d = Int(f[2]), let l = Int(f[3]), let nt = f[4].first, let nl = Int(f[5]) else { continue }
            out[f[0]] = ShiftDay(type: t, day: d, len: l, nextType: nt, nextLen: nl)
        }
        return out
    }

    static func calDays() -> [String: Character] {
        guard let raw = SharedKeychain.get("cal"), raw.hasPrefix("c1;") else { return [:] }
        var out: [String: Character] = [:]
        for rec in raw.dropFirst(3).split(separator: ";") {
            let f = rec.split(separator: ",", omittingEmptySubsequences: false).map(String.init)
            if f.count >= 2, let t = f[1].first { out[f[0]] = t }
        }
        return out
    }

    /// التاريخ الهجري لكل يوم من بيانات التطبيق: yyyy-MM-dd ← (يوم، شهر، سنة)
    static func calHijri() -> [String: (Int, Int, Int)] {
        guard let raw = SharedKeychain.get("cal"), raw.hasPrefix("c1;") else { return [:] }
        var out: [String: (Int, Int, Int)] = [:]
        for rec in raw.dropFirst(3).split(separator: ";") {
            let f = rec.split(separator: ",", omittingEmptySubsequences: false).map(String.init)
            if f.count >= 5, let d = Int(f[2]), let m = Int(f[3]), let y = Int(f[4]), (1...30).contains(d), (1...12).contains(m), y > 1000 { out[f[0]] = (d, m, y) }
        }
        return out
    }

    struct DayExtra { var ot: Double = 0; var sh: Double = 0; var vac = false; var strips: [Color] = [] }

    /// ما يضيفه تقويم التطبيق على الخانة: عمل إضافي/ناقص، إجازة، شرائط الأحداث (حقول 6–9 من سجل c1)
    static func calExtras() -> [String: DayExtra] {
        guard let raw = SharedKeychain.get("cal"), raw.hasPrefix("c1;") else { return [:] }
        var out: [String: DayExtra] = [:]
        for rec in raw.dropFirst(3).split(separator: ";") {
            let f = rec.split(separator: ",", omittingEmptySubsequences: false).map(String.init)
            guard f.count >= 8 else { continue }
            var e = DayExtra()
            e.ot = Double(f[5]) ?? 0
            e.sh = Double(f[6]) ?? 0
            e.vac = f[7] == "1"
            if f.count >= 9, !f[8].isEmpty {
                e.strips = f[8].split(separator: ":").prefix(4).compactMap { Int($0, radix: 16) }.map { Color(hex: UInt32($0)) }
            }
            out[f[0]] = e
        }
        return out
    }

    /// أيام متبقية للراتب (s) أو كعب الشيك (k) من "t1;s=...;k=..."
    static func daysTo(_ kind: String, from: Date) -> Int? {
        guard let raw = SharedKeychain.get("top"), raw.hasPrefix("t1;") else { return nil }
        let today = gregorian.startOfDay(for: from)
        let f = DateFormatter()
        f.calendar = gregorian; f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone.current; f.dateFormat = "yyyy-MM-dd"
        for part in raw.dropFirst(3).split(separator: ";") where part.hasPrefix(kind + "=") {
            for d in part.dropFirst(2).split(separator: ",") {
                if let x = f.date(from: String(d)), let n = gregorian.dateComponents([.day], from: today, to: x).day, n >= 0 { return n }
            }
        }
        return nil
    }

    static func themeId() -> String { SharedKeychain.get("theme") ?? "petro" }
}

// MARK: - الثيمات

struct Theme {
    let bg: Color, primary: Color, secondary: Color, accent: Color, pastText: Color, futureText: Color

    static func by(_ id: String) -> Theme {
        switch id {
        case "dark": return Theme(bg: Color(hex: 0x111827), primary: Color(hex: 0xF9FAFB), secondary: Color(hex: 0xD1D5DB), accent: Color(hex: 0x3CC285), pastText: Color(hex: 0x9CA3AF), futureText: Color(hex: 0x1F2937))
        case "ocean": return Theme(bg: Color(hex: 0xE0F2FE), primary: Color(hex: 0x0C2A43), secondary: Color(hex: 0x38617F), accent: Color(hex: 0x0369A1), pastText: Color(hex: 0x8AA6BC), futureText: Color(hex: 0x0C2A43))
        case "sunset": return Theme(bg: Color(hex: 0xFFEDD5), primary: Color(hex: 0x431407), secondary: Color(hex: 0x7C4A2D), accent: Color(hex: 0xC2410C), pastText: Color(hex: 0xB08A74), futureText: Color(hex: 0x431407))
        case "glass": return Theme(bg: Color(hex: 0x1E293B), primary: .white, secondary: Color(hex: 0xE5E7EB), accent: Color(hex: 0x6EE7B7), pastText: Color(hex: 0xB6BDC8), futureText: Color(hex: 0x111827))
        default: return Theme(bg: .white, primary: Color(hex: 0x111827), secondary: Color(hex: 0x4B5563), accent: Color(hex: 0x1A8754), pastText: Color(hex: 0x9CA3AF), futureText: Color(hex: 0x374151))
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

extension View {
    @ViewBuilder func widgetBackground(_ color: Color) -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            self.containerBackground(color, for: .widget)
        } else {
            self.background(color)
        }
    }
}

// MARK: - خط التطبيق (Tajawal) من أصول الأداة

enum AppFont {
    private static let registered: Bool = {
        for n in ["TajawalRegular", "TajawalBold"] {
            if let a = NSDataAsset(name: n), let p = CGDataProvider(data: a.data as CFData), let f = CGFont(p) {
                CTFontManagerRegisterGraphicsFont(f, nil)
            }
        }
        return true
    }()
    static func f(_ size: CGFloat, _ bold: Bool = false) -> Font {
        _ = registered
        return .custom(bold ? "Tajawal-Bold" : "Tajawal-Regular", fixedSize: size)
    }
}

func shortDays(_ n: Int?) -> String {
    guard let n = n else { return "—" }
    return n == 0 ? "اليوم" : daysText(n)
}

/// خانة من «الأسبوع بالحروف»: اسم اليوم ورقمه وحرف الوردية
struct WeekCell: View {
    let date: Date, type: Character?, today: Bool, past: Bool, accent: Color, compact: Bool
    var body: some View {
        let c = AppDayCell.colors(type)
        let cal = Store.gregorian
        VStack(spacing: 0) {
            if !compact {
                Text(CalendarWidgetView.weekdays[cal.component(.weekday, from: date) - 1]).font(AppFont.f(9)).opacity(0.75).lineLimit(1).minimumScaleFactor(0.7)
                Text(arabicDigits(cal.component(.day, from: date))).font(AppFont.f(18, true))
            }
            Text(type.map { typeLetter($0) } ?? "·").font(AppFont.f(compact ? (today ? 17 : 14) : 11, true))
        }
        .foregroundColor(c.fg)
        .opacity(past && !today ? 0.65 : 1)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(RoundedRectangle(cornerRadius: 8).fill(type == nil ? Color.gray.opacity(0.15) : c.bg))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(today ? accent : Color.clear, lineWidth: 2))
    }
}

/// ثلاثة أيام قبل اليوم وثلاثة بعده
struct WeekRow: View {
    let date: Date, theme: Theme, compact: Bool
    var body: some View {
        let cal = Store.gregorian
        let map = Store.calDays()
        let shift = Store.shiftDays()[Store.key(date)]
        HStack(spacing: compact ? 2 : 4) {
            ForEach(0..<7, id: \.self) { i in
                let d = cal.date(byAdding: .day, value: i - 3, to: date) ?? date
                WeekCell(date: d, type: map[Store.key(d)] ?? (i == 3 ? shift?.type : nil), today: i == 3, past: i < 3, accent: theme.accent, compact: compact)
            }
        }
    }
}

// MARK: - مساعدات العرض

/// أرقام غربية (1 2 3) كما في التطبيق
func arabicDigits(_ n: Int) -> String { String(n) }

func daysText(_ n: Int) -> String {
    if n == 1 { return "يوم واحد" }
    if n == 2 { return "يومان" }
    if n >= 3 && n <= 10 { return arabicDigits(n) + " أيام" }
    return arabicDigits(n) + " يوماً"
}

func typeLabel(_ t: Character) -> String {
    switch t { case "m": return "وردية الصباح"; case "a": return "وردية العصر"; case "n": return "وردية الليل"; default: return "راحة" }
}

func typeColor(_ t: Character) -> Color {
    switch t { case "m": return Color(hex: 0xF59E0B); case "a": return Color(hex: 0xF97316); case "n": return Color(hex: 0x6366F1); default: return Color(hex: 0x9CA3AF) }
}

func typeLetter(_ t: Character) -> String {
    switch t { case "m": return "ص"; case "a": return "م"; case "n": return "ل"; default: return "ر" }
}

struct DayChip: View {
    let text: String, type: Character, state: Int, theme: Theme, size: CGFloat
    var hijri: String = ""
    var body: some View {
        let base = typeColor(type)
        VStack(spacing: -1) {
            Text(text).font(.system(size: size * 0.42, weight: .bold))
            if !hijri.isEmpty { Text(hijri).font(.system(size: size * 0.26, weight: .semibold)).opacity(0.75) }
        }

            .foregroundColor(state == 1 ? .white : (state == 0 ? theme.pastText : theme.futureText))
            .frame(maxWidth: .infinity, minHeight: size, maxHeight: size)
            .background(RoundedRectangle(cornerRadius: 8).fill(state == 1 ? base : base.opacity(state == 0 ? 0.12 : 0.28)))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(state == 1 ? Color.white : Color.clear, lineWidth: 2))
    }
}

/// خانة اليوم كما في تقويم التطبيق (CalendarDay.tsx): لون الوردية الفاتح، ميلادي كبير وهجري صغير، حلقة اليوم/الإجازة، شرائط الأحداث، شارتا +/−
struct AppDayCell: View {
    let text: String, hijri: String, type: Character?, today: Bool, extra: Store.DayExtra, accent: Color

    static func colors(_ t: Character?) -> (bg: Color, fg: Color) {
        switch t {
        case "m": return (Color(hex: 0xFEF3C7), Color(hex: 0xB45309))
        case "a": return (Color(hex: 0xFED7AA), Color(hex: 0xC2410C))
        case "n": return (Color(hex: 0xE0E7FF), Color(hex: 0x4338CA))
        case "o": return (Color(hex: 0xF3F4F6), Color(hex: 0x6B7280))
        default: return (Color.clear, Color(hex: 0x6B7280))
        }
    }
    private func hours(_ h: Double) -> String { h == h.rounded() ? arabicDigits(Int(h)) : String(h) }

    var body: some View {
        let c = Self.colors(type)
        ZStack {
            RoundedRectangle(cornerRadius: 8).fill(c.bg)
            if !extra.strips.isEmpty && type != nil {
                VStack(spacing: 0) {
                    Spacer()
                    HStack(spacing: 0) { ForEach(0..<extra.strips.count, id: \.self) { Rectangle().fill(extra.strips[$0]) } }.frame(height: 4)
                }.clipShape(RoundedRectangle(cornerRadius: 8))
            }
            VStack(spacing: -1) {
                Text(text).font(AppFont.f(14, true))
                if !hijri.isEmpty { Text(hijri).font(AppFont.f(8)).opacity(0.65) }
            }.foregroundColor(today ? accent : c.fg)
            if extra.vac { RoundedRectangle(cornerRadius: 8).stroke(Color.red, lineWidth: 2) }
            if today { RoundedRectangle(cornerRadius: 8).stroke(accent, lineWidth: 2).padding(extra.vac ? 2 : 0) }
            if extra.ot > 0 {
                Text("+" + hours(extra.ot)).font(.system(size: 7, weight: .bold)).foregroundColor(.white)
                    .padding(.horizontal, 2).background(RoundedRectangle(cornerRadius: 3).fill(accent))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).padding(1)
            }
            if extra.sh > 0 {
                Text("\u{2212}" + hours(extra.sh)).font(.system(size: 7, weight: .bold)).foregroundColor(.white)
                    .padding(.horizontal, 2).background(RoundedRectangle(cornerRadius: 3).fill(Color.red))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading).padding(.bottom, 5).padding(1)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct Logo: View {
    var size: CGFloat
    var body: some View {
        Image("Logo").resizable().scaledToFit().frame(width: size, height: size)
    }
}

// MARK: - الخط الزمني

struct DayEntry: TimelineEntry { let date: Date }

struct DayProvider: TimelineProvider {
    func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) { completion(DayEntry(date: Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
        let cal = Store.gregorian
        let start = cal.startOfDay(for: Date())
        var entries = [DayEntry(date: Date())]
        for i in 1...7 { if let d = cal.date(byAdding: .day, value: i, to: start) { entries.append(DayEntry(date: d)) } }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: - ويدجت الوردية (صغير / متوسط 4×2 / شاشة القفل)

struct ShiftWidgetView: View {
    let entry: DayEntry
    @Environment(\.widgetFamily) var family

    var body: some View {
        let theme = Theme.by(Store.themeId())
        let days = Store.shiftDays()
        let today = days[Store.key(entry.date)]
        Group {
            switch family {
            case .accessoryInline:
                Text(today.map { typeLabel($0.type) + " · " + arabicDigits($0.day) + "/" + arabicDigits($0.len) } ?? "افتح التطبيق")
            case .accessoryRectangular:
                lockWeek(theme, today)
            case .systemSmall:
                small(theme, today)
            default:
                medium(theme, today, days)
            }
        }
        .environment(\.layoutDirection, .rightToLeft)
        .widgetBackground(theme.bg)
    }

    func small(_ theme: Theme, _ t: Store.ShiftDay?) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack { Logo(size: 22); Spacer() }
            if let t = t {
                Text(typeLabel(t.type)).font(.system(size: 17, weight: .bold)).foregroundColor(theme.primary)
                Text("اليوم " + arabicDigits(t.day) + " من " + arabicDigits(t.len)).font(.system(size: 12)).foregroundColor(theme.secondary)
                Spacer(minLength: 0)
                Text(t.len - t.day == 0 ? "آخر يوم" : "باقي " + daysText(t.len - t.day)).font(.system(size: 13, weight: .bold)).foregroundColor(theme.accent)
            } else {
                Text("افتح التطبيق لتحديث الجدول").font(.system(size: 13, weight: .bold)).foregroundColor(theme.primary)
            }
        }
    }

    /// الشريط: الأسبوع بالحروف على شاشة القفل (لا مقاس 4×1 على شاشة الآيفون الرئيسية)
    func lockWeek(_ theme: Theme, _ t: Store.ShiftDay?) -> some View {
        VStack(spacing: 2) {
            Text(t.map { typeLabel($0.type) + " · " + arabicDigits($0.day) + "/" + arabicDigits($0.len) } ?? "افتح التطبيق لتحديث الجدول")
                .font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
            if t != nil {
                let cal = Store.gregorian
                let map = Store.calDays()
                HStack(spacing: 2) {
                    ForEach(0..<7, id: \.self) { i in
                        let d = cal.date(byAdding: .day, value: i - 3, to: entry.date) ?? entry.date
                        Text(map[Store.key(d)].map { typeLetter($0) } ?? "·")
                            .font(.system(size: 13, weight: .bold))
                            .frame(maxWidth: .infinity, minHeight: 22)
                            .overlay(RoundedRectangle(cornerRadius: 5).stroke(lineWidth: i == 3 ? 1.5 : 0).opacity(i == 3 ? 1 : 0))
                    }
                }
            }
        }
    }

    func medium(_ theme: Theme, _ t: Store.ShiftDay?, _ days: [String: Store.ShiftDay]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Logo(size: 22)
                Text(t.map { typeLabel($0.type) + " · اليوم " + arabicDigits($0.day) + " من " + arabicDigits($0.len) } ?? "افتح التطبيق لتحديث الجدول")
                    .font(AppFont.f(15, true)).foregroundColor(theme.primary).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 4)
                if t != nil, let n = Store.daysTo("s", from: entry.date) {
                    Text("الراتب · " + shortDays(n)).font(AppFont.f(12)).foregroundColor(theme.accent).lineLimit(1)
                }
            }
            if let t = t {
                WeekRow(date: entry.date, theme: theme, compact: false)
                Text("بعدها: " + typeLabel(t.nextType) + " " + daysText(t.nextLen)).font(AppFont.f(12, true)).foregroundColor(theme.secondary)
            }
        }
    }
}

struct ShiftWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PetroShiftWidget", provider: DayProvider()) { entry in
            ShiftWidgetView(entry: entry)
        }
        .configurationDisplayName("ورديتي")
        .description("ورديتك واليوم الحالي والأيام المتبقية منها")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - التنقل بين الأشهر (iOS 17 فأحدث)

enum CalNav {
    static let key = "cal_offset"
    static var offset: Int {
        get { max(-12, min(12, UserDefaults.standard.integer(forKey: key))) }
        set { UserDefaults.standard.set(max(-12, min(12, newValue)), forKey: key) }
    }
}

struct CalendarNavIntent: AppIntent {
    static var title: LocalizedStringResource = "تقليب التقويم"
    static var isDiscoverable: Bool = false
    @Parameter(title: "delta") var delta: Int
    init() {}
    init(delta: Int) { self.delta = delta }
    func perform() async throws -> some IntentResult {
        CalNav.offset = delta == 0 ? 0 : CalNav.offset + delta
        return .result()
    }
}

// MARK: - ويدجت التقويم (كبير 4×4)

struct CalendarWidgetView: View {
    let entry: DayEntry
    var offsetOverride: Int? = nil
    static let months = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
    static let weekdays = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"]
    static let hijriMonths = ["محرم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان", "رمضان", "شوال", "ذو القعدة", "ذو الحجة"]

    var body: some View {
        content(Theme.by(Store.themeId()))
            .environment(\.layoutDirection, .rightToLeft)
            .widgetBackground(Theme.by(Store.themeId()).bg)
    }

    @ViewBuilder func arrow(_ name: String, _ delta: Int) -> some View {
        if #available(iOSApplicationExtension 17.0, iOS 17.0, *) {
            Button(intent: CalendarNavIntent(delta: delta)) {
                Image(systemName: name).font(.system(size: 14, weight: .bold)).foregroundColor(.white)
                    .frame(width: 34, height: 30).contentShape(Rectangle())
            }.buttonStyle(.plain)
        }
    }

    func stripCell(_ title: String, _ value: String, _ theme: Theme) -> some View {
        HStack(spacing: 4) {
            Text(title).font(AppFont.f(11)).foregroundColor(theme.secondary)
            Spacer(minLength: 2)
            Text(value).font(AppFont.f(12, true)).foregroundColor(theme.primary)
        }
        .lineLimit(1).padding(.horizontal, 8).padding(.vertical, 3)
        .background(RoundedRectangle(cornerRadius: 8).fill(theme.accent.opacity(0.10)))
    }

    func content(_ theme: Theme) -> some View {
        let cal = Store.gregorian
        let map = Store.calDays()
        let hj = Store.calHijri()
        let ex = Store.calExtras()
        let offsetMonths = offsetOverride ?? CalNav.offset
        let base = cal.date(from: cal.dateComponents([.year, .month], from: entry.date)) ?? entry.date
        let first = cal.date(byAdding: .month, value: offsetMonths, to: base) ?? base
        let comps = cal.dateComponents([.year, .month], from: first)
        let offset = cal.component(.weekday, from: first) - 1
        let dim = cal.range(of: .day, in: .month, for: first)?.count ?? 30
        let rows = (offset + dim + 6) / 7
        let todayKey = Store.key(entry.date)
        let last = cal.date(byAdding: .day, value: dim - 1, to: first) ?? first
        var hijriLine = ""
        if let a = hj[Store.key(first)], let z = hj[Store.key(last)] {
            let am = Self.hijriMonths[a.1 - 1], zm = Self.hijriMonths[z.1 - 1]
            hijriLine = a.1 == z.1 ? am + " " + arabicDigits(a.2) : (a.2 == z.2 ? am + " – " + zm + " " + arabicDigits(a.2) : am + " " + arabicDigits(a.2) + " – " + zm + " " + arabicDigits(z.2))
        }
        return VStack(spacing: 4) {
            HStack(spacing: 6) {
                stripCell("الراتب", shortDays(Store.daysTo("s", from: entry.date)), theme)
                stripCell("كعب الشيك", shortDays(Store.daysTo("k", from: entry.date)), theme)
            }
            HStack(spacing: 0) {
                arrow("chevron.backward", -1)
                Spacer(minLength: 0)
                VStack(spacing: -2) {
                    Text(Self.months[(comps.month ?? 1) - 1] + " " + arabicDigits(comps.year ?? 2026)).font(AppFont.f(15, true))
                    if !hijriLine.isEmpty { Text(hijriLine).font(AppFont.f(10)).opacity(0.85) }
                }.foregroundColor(.white).lineLimit(1)
                Spacer(minLength: 0)
                arrow("chevron.forward", 1)
            }
            .padding(.vertical, 2)
            .background(RoundedRectangle(cornerRadius: 10).fill(theme.accent))
            HStack(spacing: 3) {
                ForEach(0..<7, id: \.self) { i in
                    Text(Self.weekdays[i]).font(AppFont.f(10, true)).foregroundColor(theme.secondary).frame(maxWidth: .infinity).lineLimit(1).minimumScaleFactor(0.8)
                }
            }
            VStack(spacing: 3) {
                ForEach(0..<rows, id: \.self) { row in
                    HStack(spacing: 3) {
                        ForEach(0..<7, id: \.self) { col in
                            let day = row * 7 + col - offset + 1
                            if day >= 1 && day <= dim, let d = cal.date(byAdding: .day, value: day - 1, to: first) {
                                let k = Store.key(d)
                                Link(destination: URL(string: "petro://day/" + k)!) {
                                    AppDayCell(text: arabicDigits(day), hijri: hj[k].map { arabicDigits($0.0) } ?? "", type: map[k], today: k == todayKey, extra: ex[k] ?? Store.DayExtra(), accent: theme.accent)
                                }
                            } else {
                                RoundedRectangle(cornerRadius: 8).fill(Color.gray.opacity(0.08)).frame(maxWidth: .infinity, maxHeight: .infinity)
                            }
                        }
                    }
                }
            }
            HStack(spacing: 6) {
                ForEach(Array("mano"), id: \.self) { t in
                    Text(typeLetter(t) + " " + typeLabel(t).replacingOccurrences(of: "وردية ", with: ""))
                        .font(AppFont.f(10, true)).foregroundColor(AppDayCell.colors(t).fg).lineLimit(1)
                        .padding(.horizontal, 8).padding(.vertical, 1)
                        .background(RoundedRectangle(cornerRadius: 6).fill(AppDayCell.colors(t).bg))
                }
            }
        }
    }
}

struct CalendarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PetroCalendarWidget", provider: DayProvider()) { entry in
            CalendarWidgetView(entry: entry)
        }
        .configurationDisplayName("تقويم الورديات")
        .description("تقويم الشهر كاملاً بألوان ورديتك")
        .supportedFamilies([.systemLarge, .systemExtraLarge])
    }
}

@main
struct PetroWidgetBundle: WidgetBundle {
    var body: some Widget {
        ShiftWidget()
        CalendarWidget()
    }
}
