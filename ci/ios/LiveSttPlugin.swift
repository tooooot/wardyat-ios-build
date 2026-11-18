import Foundation
import Capacitor
import Speech
import AVFoundation

/// تفريغ متصل موحّد (آيفون): التطبيق يملك الميكروفون (AVAudioEngine) ويغذّي SFSpeechRecognizer،
/// مع ذاكرة حلقية تُسبق إلى كل جلسة جديدة وتدوير استباقي قبل حد الدقيقة. النص تراكمي عبر الحدث sttText.
/// المصدر: مختبر labn لآيفون (اختُبر: جلسة واحدة عبر صمت 16 ثانية، بلا أخطاء).
@objc(LiveSttPlugin)
public class LiveSttPlugin: CAPPlugin, CAPBridgedPlugin {
  public let identifier = "LiveSttPlugin"
  public let jsName = "LiveStt"
  public let pluginMethods: [CAPPluginMethod] = [
    CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
    CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
    CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    CAPPluginMethod(name: "mute", returnType: CAPPluginReturnPromise),
    CAPPluginMethod(name: "audio", returnType: CAPPluginReturnPromise),
  ]

  private let engine = AVAudioEngine()
  private let lock = NSLock()
  private var rec: SFSpeechRecognizer?
  private var req: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  private var running = false
  private var muted = false
  private var sessions = 0
  private var texts: [String] = []
  private var ring: [AVAudioPCMBuffer] = []
  private var sessStart = Date()
  private var pcm = Data()
  private var conv: AVAudioConverter?
  private var timer: Timer?
  private var lastEmit = ""
  private var observing = false

  @objc func status(_ call: CAPPluginCall) {
    call.resolve(["ready": SFSpeechRecognizer(locale: Locale(identifier: "ar-SA")) != nil, "continuous": true])
  }

  @objc func start(_ call: CAPPluginCall) {
    let lang = call.getString("lang") ?? "ar-SA"
    SFSpeechRecognizer.requestAuthorization { st in
      guard st == .authorized else { call.reject("not-allowed"); return }
      AVAudioSession.sharedInstance().requestRecordPermission { ok in
        DispatchQueue.main.async {
          guard ok else { call.reject("not-allowed"); return }
          self.begin(lang, call)
        }
      }
    }
  }

  private func begin(_ lang: String, _ call: CAPPluginCall) {
    haltInternal(notify: false)
    guard let r = SFSpeechRecognizer(locale: Locale(identifier: lang)), r.isAvailable else { call.reject("no-recognizer"); return }
    rec = r; running = true; muted = false; sessions = 0; texts = []; ring = []; pcm = Data(); lastEmit = ""
    do { try startEngine() } catch { running = false; call.reject("audio-capture"); return }
    startSession()
    timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.tick() }
    if !observing {
      observing = true
      NotificationCenter.default.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
    }
    DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = true }
    call.resolve(["continuous": true])
  }

  @objc func stop(_ call: CAPPluginCall) { DispatchQueue.main.async { self.haltInternal(notify: true); call.resolve() } }
  @objc func mute(_ call: CAPPluginCall) { muted = call.getBool("on") ?? true; call.resolve() }
  @objc func audio(_ call: CAPPluginCall) { call.resolve(["b64": pcm.base64EncodedString()]) }

  private func haltInternal(notify: Bool) {
    let was = running; running = false; timer?.invalidate(); timer = nil
    if engine.isRunning { engine.inputNode.removeTap(onBus: 0); engine.stop() }
    lock.lock(); let o = req; req = nil; lock.unlock(); o?.endAudio(); task?.cancel(); task = nil
    DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = false }
    if was && notify { notifyListeners("sttEnded", data: [:]) }
  }

  private func startEngine() throws {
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

  private func copy(_ b: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard let n = AVAudioPCMBuffer(pcmFormat: b.format, frameCapacity: b.frameLength) else { return nil }
    n.frameLength = b.frameLength
    if let s = b.floatChannelData, let d = n.floatChannelData {
      for c in 0..<Int(b.format.channelCount) { if muted { memset(d[c], 0, Int(b.frameLength) * MemoryLayout<Float>.size) } else { memcpy(d[c], s[c], Int(b.frameLength) * MemoryLayout<Float>.size) } }
    }
    return n
  }

  private func onBuffer(_ b: AVAudioPCMBuffer) {
    guard running, let c = copy(b) else { return }
    lock.lock()
    ring.append(c); if ring.count > 12 { ring.removeFirst() }
    req?.append(c)
    lock.unlock()
    if pcm.count < 16000 * 2 * 75, let cv = conv, let out = AVAudioPCMBuffer(pcmFormat: cv.outputFormat, frameCapacity: AVAudioFrameCount(Double(b.frameLength) * 16000 / b.format.sampleRate) + 64) {
      var fed = false
      cv.convert(to: out, error: nil) { _, st in if fed { st.pointee = .noDataNow; return nil }; fed = true; st.pointee = .haveData; return c }
      if let p = out.int16ChannelData?[0] { pcm.append(Data(bytes: p, count: Int(out.frameLength) * 2)) }
    }
  }

  private func startSession() {
    guard running, let rec = rec else { return }
    let r = SFSpeechAudioBufferRecognitionRequest(); r.shouldReportPartialResults = true; r.taskHint = .dictation
    lock.lock()
    for b in ring { r.append(b) }
    let old = req; req = r; sessions += 1; texts.append(""); sessStart = Date()
    lock.unlock()
    old?.endAudio()
    let my = sessions
    task = rec.recognitionTask(with: r) { [weak self] res, err in DispatchQueue.main.async { self?.onResult(res, err, my) } }
  }

  private func onResult(_ res: SFSpeechRecognitionResult?, _ err: Error?, _ my: Int) {
    if let res = res {
      if my - 1 < texts.count { texts[my - 1] = res.bestTranscription.formattedString }
      emit()
      if res.isFinal && my == sessions { restartSoon() }
    }
    if err != nil && my == sessions { restartSoon() }
  }

  private func emit() {
    let t = texts.joined(separator: " ").trimmingCharacters(in: .whitespaces)
    if t.isEmpty || t == lastEmit { return }
    lastEmit = t
    notifyListeners("sttText", data: ["text": t, "sessions": sessions])
  }

  private func restartSoon() {
    guard running else { return }
    lock.lock(); let o = req; req = nil; lock.unlock(); o?.endAudio()
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in self?.startSession() }
  }

  private func tick() {
    guard running else { return }
    if Date().timeIntervalSince(sessStart) > 50 { startSession() }   // تدوير استباقي قبل حد الدقيقة
  }

  @objc private func interrupted(_ n: Notification) {
    guard running, let v = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let t = AVAudioSession.InterruptionType(rawValue: v) else { return }
    if t == .ended { do { try startEngine() } catch {}; restartSoon() }
  }
}
