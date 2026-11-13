// يغذّي ملف wav لمتعرّف آبل (SFSpeechRecognizer) بسرعة الزمن الحقيقي (أجزاء 100ms) ويطبع كل نتيجة جزئية بزمنها: سطر JSON لكل نتيجة
import Foundation
import Speech
import AVFoundation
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
let req = SFSpeechAudioBufferRecognitionRequest(); req.shouldReportPartialResults = true
let t0 = Date(); var done = false
let task = rec.recognitionTask(with: req) { r, e in
  let ms = Int(Date().timeIntervalSince(t0) * 1000)
  if let r = r { out(["k": "res", "t": ms, "w": r.bestTranscription.formattedString, "fin": r.isFinal, "n": r.bestTranscription.segments.count]); if r.isFinal { done = true } }
  if let e = e { out(["k": "err", "t": ms, "m": "\(e)"]); done = true }
}
guard let f = try? AVAudioFile(forReading: URL(fileURLWithPath: path)) else { out(["k": "nofile"]); exit(5) }
let fmt = f.processingFormat, chunk = AVAudioFrameCount(fmt.sampleRate / 10)
while f.framePosition < f.length {
  guard let b = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: chunk) else { break }
  do { try f.read(into: b, frameCount: chunk) } catch { break }
  if b.frameLength == 0 { break }
  req.append(b); Thread.sleep(forTimeInterval: 0.1 / speed)
}
req.endAudio(); out(["k": "audio_end", "t": Int(Date().timeIntervalSince(t0) * 1000)])
let end = Date().addingTimeInterval(25); while !done && Date() < end { RunLoop.current.run(until: Date().addingTimeInterval(0.2)) }
task.cancel(); out(["k": "done"])
