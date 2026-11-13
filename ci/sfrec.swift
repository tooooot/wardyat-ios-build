// يغذّي ملف wav لمتعرّف آبل (SFSpeechRecognizer) بسرعة الزمن الحقيقي (أجزاء 100ms) ويطبع كل نتيجة جزئية بزمنها: سطر JSON لكل نتيجة
import Foundation
import Speech
import AVFoundation
import UIKit

func run() {
  let a = CommandLine.arguments
  let path = a[1], loc = a.count > 2 ? a[2] : "ar-SA", speed = a.count > 3 ? Double(a[3]) ?? 1 : 1
  setvbuf(stdout, nil, _IOLBF, 0)
  func out(_ o: [String: Any]) { if let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) { print(s) } }
  let sem = DispatchSemaphore(value: 0)
  out(["k": "auth0", "v": SFSpeechRecognizer.authorizationStatus().rawValue])
  if SFSpeechRecognizer.authorizationStatus() != .authorized {
    SFSpeechRecognizer.requestAuthorization { st in out(["k": "auth", "v": st.rawValue]); sem.signal() }
    if sem.wait(timeout: .now() + 40) == .timedOut { out(["k": "auth_timeout"]); exit(3) }
  }
  guard let rec = SFSpeechRecognizer(locale: Locale(identifier: loc)) else { out(["k": "no_recognizer", "loc": loc]); exit(4) }
  out(["k": "info", "avail": rec.isAvailable, "ondevice": rec.supportsOnDeviceRecognition, "loc": loc])
  var req = SFSpeechAudioBufferRecognitionRequest(); req.shouldReportPartialResults = true
  let t0 = Date(); var done = false, tStart = Date(), sess = 0
  var task: SFSpeechRecognitionTask? = nil
  func begin() {
    sess += 1; tStart = Date(); req = SFSpeechAudioBufferRecognitionRequest(); req.shouldReportPartialResults = true
    let my = sess
    task = rec.recognitionTask(with: req) { r, e in
      let ms = Int(Date().timeIntervalSince(t0) * 1000)
      if let r = r { out(["k": "res", "t": ms, "s": my, "w": r.bestTranscription.formattedString, "fin": r.isFinal]) }
      if let e = e { out(["k": "err", "t": ms, "s": my, "m": "\(e)"]) }
    }
  }
  begin()
  guard let f = try? AVAudioFile(forReading: URL(fileURLWithPath: path)) else { out(["k": "nofile"]); exit(5) }
  let fmt = f.processingFormat, chunk = AVAudioFrameCount(fmt.sampleRate / 10)
  while f.framePosition < f.length {
    guard let b = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: chunk) else { break }
    do { try f.read(into: b, frameCount: chunk) } catch { break }
    if b.frameLength == 0 { break }
    if Date().timeIntervalSince(tStart) > 50 { req.endAudio(); out(["k": "sr_end", "t": Int(Date().timeIntervalSince(t0) * 1000)]); Thread.sleep(forTimeInterval: 0.3); begin() }
    req.append(b); Thread.sleep(forTimeInterval: 0.1 / speed)
  }
  req.endAudio(); out(["k": "audio_end", "t": Int(Date().timeIntervalSince(t0) * 1000)])
  Thread.sleep(forTimeInterval: 6)
  task?.cancel(); out(["k": "done"])
  exit(0)
}
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ application: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds); window?.rootViewController = UIViewController(); window?.makeKeyAndVisible()
    DispatchQueue.global().async { run() }
    return true
  }
}
UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(AppDelegate.self))
