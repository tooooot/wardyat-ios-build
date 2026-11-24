import UIKit
import Speech
import AVFoundation

// مختبر آيفون: SFSpeechRecognizer + AVAudioEngine بميكروفون يملكه التطبيق، يدوّر الجلسات دون فقد صوت (يُعيد آخر ثانية من الصوت إلى الجلسة الجديدة)

struct Passage { let name: String; let loc: String; let ref: String; let shown: String }
let PASSAGES = [
  Passage(name: "عربي", loc: "ar-SA", ref: "دخلت المتجر مع أخي أردنا شراء حذاء رياضي وجدنا حذاء جميلا بسعر مناسب", shown: "دَخَلْتُ الْمَتْجَرَ مَعَ أَخِي. أَرَدْنَا شِرَاءَ حِذَاءٍ رِيَاضِي. وَجَدْنَا حِذَاءً جَمِيلاً بِسِعْرٍ مُنَاسِبٍ."),
  Passage(name: "English", loc: "en-US", ref: "I went to the store with my brother we wanted to buy sports shoes we found nice shoes at a good price", shown: "I went to the store with my brother. We wanted to buy sports shoes. We found nice shoes at a good price."),
  Passage(name: "قرآن", loc: "ar-SA", ref: "قل هو الله أحد الله الصمد لم يلد ولم يولد ولم يكن له كفوا أحد", shown: "قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ"),
  Passage(name: "ص61", loc: "ar-SA", ref: "قل ءامنا بالله وما انزل علينا وما انزل علي ابرهيم واسمعيل واسحق ويعقوب والاسباط وما اوتي موسي وعيسي والنبيون من ربهم لا نفرق بين احد منهم ونحن له مسلمون ومن يبتغ غير الاسلم دينا فلن يقبل منه وهو في الاخره من الخسرين كيف يهدي الله قوما كفروا بعد ايمنهم وشهدوا ان الرسول حق وجاءهم البينت والله لا يهدي القوم الظلمين اوليك جزاوهم ان عليهم لعنه الله والمليكه والناس اجمعين خلدين فيها لا يخفف عنهم العذاب ولا هم ينظرون الا الذين تابوا من بعد ذلك واصلحوا فان الله غفور رحيم ان الذين كفروا بعد ايمنهم ثم ازدادوا كفرا لن تقبل توبتهم واوليك هم الضالون ان الذين كفروا وماتوا وهم كفار فلن يقبل من احدهم ملء الارض ذهبا ولو افتدي به اوليك لهم عذاب اليم وما لهم من نصرين", shown: "قل ءامنا بالله وما انزل علينا وما انزل علي ابرهيم واسمعيل واسحق ويعقوب والاسباط وما اوتي موسي وعيسي والنبيون من ربهم لا نفرق بين احد منهم ونحن له مسلمون ومن يبتغ غير الاسلم دينا فلن يقبل منه وهو في الاخره من الخسرين كيف يهدي الله قوما كفروا بعد ايمنهم وشهدوا ان الرسول حق وجاءهم البينت والله لا يهدي القوم الظلمين اوليك جزاوهم ان عليهم لعنه الله والمليكه والناس اجمعين خلدين فيها لا يخفف عنهم العذاب ولا هم ينظرون الا الذين تابوا من بعد ذلك واصلحوا فان الله غفور رحيم ان الذين كفروا بعد ايمنهم ثم ازدادوا كفرا لن تقبل توبتهم واوليك هم الضالون ان الذين كفروا وماتوا وهم كفار فلن يقبل من احدهم ملء الارض ذهبا ولو افتدي به اوليك لهم عذاب اليم وما لهم من نصرين"),
]

func norm(_ t: String) -> [String] {
  var s = ""
  for u in t.unicodeScalars {
    if (u.value >= 0x064B && u.value <= 0x065F) || u.value == 0x0640 || u.value == 0x0670 { continue }
    s.unicodeScalars.append(u)
  }
  s = s.replacingOccurrences(of: "أ", with: "ا").replacingOccurrences(of: "إ", with: "ا").replacingOccurrences(of: "آ", with: "ا").replacingOccurrences(of: "ى", with: "ي").replacingOccurrences(of: "ة", with: "ه").lowercased()
  let parts = s.components(separatedBy: CharacterSet.letters.inverted).filter { !$0.isEmpty }
  return parts
}
// أي كلمة مسموعة تطابق كلمة من النص المرجعي (أطول تتابع مشترك): الأخضر للمطابق فقط، والباقي رمادي، كي لا يبدو كل المسموع صحيحاً
func matchedHeard(_ ref: [String], _ hs: [String]) -> [Bool] {
  let hn = hs.map { norm($0).joined() }
  var out = Array(repeating: false, count: hs.count)
  if ref.isEmpty || hn.isEmpty { return out }
  var d = Array(repeating: Array(repeating: 0, count: hn.count + 1), count: ref.count + 1)
  for i in 1...ref.count { for j in 1...hn.count { d[i][j] = ref[i-1] == hn[j-1] ? d[i-1][j-1] + 1 : max(d[i-1][j], d[i][j-1]) } }
  var i = ref.count, j = hn.count
  while i > 0 && j > 0 { if ref[i-1] == hn[j-1] { out[j-1] = true; i -= 1; j -= 1 } else if d[i-1][j] >= d[i][j-1] { i -= 1 } else { j -= 1 } }
  return out
}
func colored(_ f: String, _ ref: [String], size: CGFloat, bold: Bool) -> NSAttributedString {
  let hs = f.split(separator: " ").map(String.init), m = matchedHeard(ref, hs)
  let font: UIFont = bold ? .boldSystemFont(ofSize: size) : .systemFont(ofSize: size)
  let g = UIColor(red: 0.12, green: 0.48, blue: 0.3, alpha: 1), gr = UIColor(white: 0.5, alpha: 1)
  let r = NSMutableAttributedString()
  for (k, w) in hs.enumerated() { r.append(NSAttributedString(string: w + " ", attributes: [.font: font, .foregroundColor: m[k] ? g : gr])) }
  return r
}

func lcs(_ a: [String], _ b: [String]) -> Int {
  if a.isEmpty || b.isEmpty { return 0 }
  var d = Array(repeating: Array(repeating: 0, count: b.count + 1), count: a.count + 1)
  for i in 1...a.count { for j in 1...b.count { d[i][j] = a[i-1] == b[j-1] ? d[i-1][j-1] + 1 : max(d[i-1][j], d[i][j-1]) } }
  return d[a.count][b.count]
}

final class VC: UIViewController {
  let seg = UISegmentedControl(items: PASSAGES.map { $0.name })
  let refL = UILabel(), nowL = UILabel(), statL = UILabel(), logL = UILabel(), infoL = UILabel()
  let tv = UITextView()
  let onDev = UISwitch()
  let engine = AVAudioEngine()
  let lock = NSLock()
  var rec: SFSpeechRecognizer?
  var req: SFSpeechAudioBufferRecognitionRequest?
  var task: SFSpeechRecognitionTask?
  var running = false
  var sessions = 0, errors = 0, results = 0, interruptions = 0
  var texts: [String] = []
  var errCodes = ""
  var ring: [AVAudioPCMBuffer] = []
  var sessStart = Date(), t0 = Date(), lastResultAt = Date(), maxQuiet = 0.0
  var log = ""
  var pcm = Data()
  var conv: AVAudioConverter?
  var tl = ""
  var timer: Timer?

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = UIColor(red: 0.98, green: 0.97, blue: 0.945, alpha: 1)
    seg.selectedSegmentIndex = 0; seg.addTarget(self, action: #selector(changed), for: .valueChanged)
    refL.numberOfLines = 0; refL.textAlignment = .right; refL.font = .systemFont(ofSize: 17); refL.textColor = UIColor(white: 0.35, alpha: 1)
    nowL.numberOfLines = 3; nowL.textAlignment = .right; nowL.font = .boldSystemFont(ofSize: 28); nowL.textColor = UIColor(white: 0.25, alpha: 1); nowL.text = "…"
    tv.isEditable = false; tv.font = .systemFont(ofSize: 20); tv.textAlignment = .right; tv.backgroundColor = .clear
    statL.numberOfLines = 0; statL.font = .systemFont(ofSize: 12); statL.textColor = .darkGray
    logL.numberOfLines = 3; logL.font = .systemFont(ofSize: 10); logL.textColor = .gray
    infoL.numberOfLines = 0; infoL.font = .systemFont(ofSize: 11); infoL.textColor = .gray
    let devRow = UIStackView(arrangedSubviews: [UILabel(), onDev]); (devRow.arrangedSubviews[0] as! UILabel).text = "على الجهاز فقط (بلا إنترنت)"; devRow.spacing = 8
    let b1 = btn("ابدأ", #selector(start)), b2 = btn("إيقاف وإرسال", #selector(stopSend)), b3 = btn("مسح", #selector(clear))
    let row = UIStackView(arrangedSubviews: [b1, b2, b3]); row.distribution = .fillEqually; row.spacing = 8
    let st = UIStackView(arrangedSubviews: [seg, refL, nowL, tv, statL, logL, infoL, devRow, row]); st.axis = .vertical; st.spacing = 8
    st.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(st)
    NSLayoutConstraint.activate([st.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8), st.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -8), st.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 14), st.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -14)])
    tv.setContentHuggingPriority(.defaultLow, for: .vertical)
    changed()
    NotificationCenter.default.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(routeChanged(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
    SFSpeechRecognizer.requestAuthorization { _ in }
    AVAudioSession.sharedInstance().requestRecordPermission { _ in }
    draw()
  }
  func btn(_ t: String, _ a: Selector) -> UIButton { let b = UIButton(type: .system); b.setTitle(t, for: .normal); b.backgroundColor = UIColor(white: 0.9, alpha: 1); b.layer.cornerRadius = 8; b.heightAnchor.constraint(equalToConstant: 44).isActive = true; b.addTarget(self, action: a, for: .touchUpInside); return b }
  var P: Passage { PASSAGES[seg.selectedSegmentIndex] }
  @objc func changed() {
    if running { stopAll(send: false) }
    refL.text = "اقرأ: " + P.shown
    let r = SFSpeechRecognizer(locale: Locale(identifier: P.loc))
    infoL.text = "\(P.loc): متاح=\(r?.isAvailable ?? false) على الجهاز=\(r?.supportsOnDeviceRecognition ?? false) · \(UIDevice.current.model) iOS \(UIDevice.current.systemVersion)"
  }
  @objc func clear() { texts = Array(repeating: "", count: texts.count); draw() }
  func lg(_ s: String) { let t = String(format: "%.1f", Date().timeIntervalSince(t0)); let l = "\(t)s \(s)"; log += l + "\n"; if log.count > 6000 { log = String(log.suffix(4000)) }; logL.text = l }

  @objc func start() {
    if running { return }
    guard let r = SFSpeechRecognizer(locale: Locale(identifier: P.loc)), r.isAvailable else { lg("المتعرّف غير متاح"); return }
    guard SFSpeechRecognizer.authorizationStatus() == .authorized else { lg("لا إذن تعرّف: \(SFSpeechRecognizer.authorizationStatus().rawValue)"); SFSpeechRecognizer.requestAuthorization { _ in }; return }
    rec = r; running = true; sessions = 0; errors = 0; results = 0; interruptions = 0; texts = []; errCodes = ""; log = ""; pcm = Data(); tl = ""; t0 = Date(); maxQuiet = 0; lastResultAt = Date(); ring = []
    do { try startEngine() } catch { lg("محرك الصوت فشل: \(error)"); running = false; return }
    startSession()
    timer?.invalidate(); timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.tick() }
    UIApplication.shared.isIdleTimerDisabled = true
    draw()
  }
  func startEngine() throws {
    let s = AVAudioSession.sharedInstance()
    try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth])
    try s.setActive(true)
    let input = engine.inputNode
    let fmt = input.outputFormat(forBus: 0)
    if let target = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true) { conv = AVAudioConverter(from: fmt, to: target) }
    input.removeTap(onBus: 0)
    input.installTap(onBus: 0, bufferSize: 4096, format: fmt) { [weak self] b, _ in self?.onBuffer(b) }
    engine.prepare(); try engine.start()
  }
  func copy(_ b: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard let n = AVAudioPCMBuffer(pcmFormat: b.format, frameCapacity: b.frameLength) else { return nil }
    n.frameLength = b.frameLength
    if let s = b.floatChannelData, let d = n.floatChannelData { for c in 0..<Int(b.format.channelCount) { memcpy(d[c], s[c], Int(b.frameLength) * MemoryLayout<Float>.size) } }
    return n
  }
  func onBuffer(_ b: AVAudioPCMBuffer) {
    guard running, let c = copy(b) else { return }
    lock.lock()
    ring.append(c); if ring.count > 12 { ring.removeFirst() }
    req?.append(c)
    lock.unlock()
    if pcm.count < 16000 * 2 * 90, let cv = conv, let out = AVAudioPCMBuffer(pcmFormat: cv.outputFormat, frameCapacity: AVAudioFrameCount(Double(b.frameLength) * 16000 / b.format.sampleRate) + 64) {
      var fed = false
      cv.convert(to: out, error: nil) { _, st in if fed { st.pointee = .noDataNow; return nil }; fed = true; st.pointee = .haveData; return c }
      if let p = out.int16ChannelData?[0] { pcm.append(Data(bytes: p, count: Int(out.frameLength) * 2)) }
    }
  }
  func startSession() {
    guard running, let rec = rec else { return }
    let r = SFSpeechAudioBufferRecognitionRequest(); r.shouldReportPartialResults = true; r.taskHint = .dictation
    if onDev.isOn && rec.supportsOnDeviceRecognition { r.requiresOnDeviceRecognition = true }
    lock.lock()
    for b in ring { r.append(b) }
    let old = req; req = r; sessions += 1; texts.append(""); sessStart = Date()
    lock.unlock()
    old?.endAudio()
    let my = sessions
    lg("بدأت جلسة \(my) (ring=\(ring.count))")
    task = rec.recognitionTask(with: r) { [weak self] res, err in DispatchQueue.main.async { self?.onResult(res, err, my) } }
  }
  func onResult(_ res: SFSpeechRecognitionResult?, _ err: Error?, _ my: Int) {
    if let res = res {
      results += 1
      let now = Date(); maxQuiet = max(maxQuiet, now.timeIntervalSince(lastResultAt)); lastResultAt = now
      if my - 1 < texts.count { texts[my - 1] = res.bestTranscription.formattedString }
      tl += "\(Int(now.timeIntervalSince(t0) * 10)):\(norm(full()).count) "
      if res.isFinal { lg("final s\(my)"); if my == sessions { restartSoon() } }
    }
    if let e = err as NSError? {
      errors += 1; if errCodes.count < 80 { errCodes += "\(e.domain.prefix(3))\(e.code)," }
      lg("خطأ s\(my): \(e.domain) \(e.code)")
      if my == sessions { restartSoon() }
    }
    draw()
  }
  func restartSoon() {
    guard running else { return }
    lock.lock(); let o = req; req = nil; lock.unlock(); o?.endAudio()
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in self?.startSession() }
  }
  func tick() {
    guard running else { return }
    // قبل حد الدقيقة تقريباً: جلسة جديدة تبدأ أولاً ثم تُغلق القديمة فلا يضيع صوت
    if Date().timeIntervalSince(sessStart) > 50 { lg("تدوير استباقي"); startSession() }
    draw()
  }
  func full() -> String { texts.joined(separator: " ").trimmingCharacters(in: .whitespaces) }
  func draw() {
    let f = full()
    if running && !f.isEmpty { let t = f.count > 70 ? "…" + String(f.suffix(70)) : f; nowL.attributedText = colored(t, norm(P.ref), size: 28, bold: true) } else { nowL.attributedText = nil; nowL.text = running ? "يستمع… تكلّم" : "متوقف" }
    if f.isEmpty { tv.text = "اختر اللغة واضغط ابدأ…" } else { tv.attributedText = colored(f, norm(P.ref), size: 20, bold: false) }
    if !f.isEmpty { tv.scrollRangeToVisible(NSRange(location: max(0, tv.text.count - 1), length: 1)) }
    statL.text = "\(running ? "يستمع" : "متوقف") · جلسات \(sessions) · نتائج \(results) · أخطاء \(errors) [\(errCodes)] · أطول صمت بلا نتيجة \(String(format: "%.1f", maxQuiet))s · مقاطعات \(interruptions)"
  }
  @objc func interrupted(_ n: Notification) {
    guard let v = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let t = AVAudioSession.InterruptionType(rawValue: v) else { return }
    if t == .began { interruptions += 1; lg("مقاطعة: بدأت (مكالمة/إشعار)") }
    else if running { lg("مقاطعة: انتهت، أعيد تشغيل الصوت"); do { try startEngine() } catch { lg("فشل الاستئناف: \(error)") }; restartSoon() }
  }
  @objc func routeChanged(_ n: Notification) { if running { lg("تغيّر مسار الصوت") } }
  func stopAll(send: Bool) {
    let was = running; running = false; timer?.invalidate()
    engine.inputNode.removeTap(onBus: 0); engine.stop()
    lock.lock(); let o = req; req = nil; lock.unlock(); o?.endAudio(); task?.cancel()
    UIApplication.shared.isIdleTimerDisabled = false
    if was && send { sendReport() }
    draw()
  }
  @objc func stopSend() { stopAll(send: true) }
  func post(_ u: String, _ body: Data, _ ct: String) {
    guard let url = URL(string: u) else { return }
    var r = URLRequest(url: url); r.httpMethod = "POST"; r.httpBody = body; r.setValue(ct, forHTTPHeaderField: "Content-Type"); r.timeoutInterval = 20
    URLSession.shared.dataTask(with: r) { _, resp, _ in DispatchQueue.main.async { self.logL.text = "أُرسل ✓ \((resp as? HTTPURLResponse)?.statusCode ?? 0)" } }.resume()
  }
  func sendReport() {
    let f = full(), hw = norm(f), rw = norm(P.ref), hit = lcs(rw, hw), secs = Int(Date().timeIntervalSince(t0))
    let msg = "ios \(P.name) \(UIDevice.current.model) i\(UIDevice.current.systemVersion) \(secs)s S\(sessions) E\(errors)[\(errCodes)] mq\(String(format: "%.1f", maxQuiet))s int\(interruptions) w\(hw.count) hit\(hit)/\(rw.count)\(onDev.isOn ? " dev" : "")"
    let diag: [String: Any] = ["kid": "lab", "ev": "lab:native", "msg": String(msg.prefix(155)), "pf": "ios", "v": "labios1"]
    if let d = try? JSONSerialization.data(withJSONObject: diag) { post("https://talaqa.wardyat.net/api/diag", d, "application/json") }
    let rep: [String: Any] = ["mode": "ios-\(P.name)", "dev": UIDevice.current.model, "secs": secs, "sessions": sessions, "errors": errCodes, "text": f, "tl": tl, "log": String(log.suffix(20000))]
    if let d = try? JSONSerialization.data(withJSONObject: rep) { post("https://talaqa.wardyat.net/api/lab", d, "application/json") }
    if pcm.count > 1000 { post("https://talaqa.wardyat.net/api/vaudio?kid=labios", pcm.base64EncodedData(), "text/plain") }
  }
}

class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds); window?.rootViewController = VC(); window?.makeKeyAndVisible(); return true
  }
}
UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(AppDelegate.self))
