#!/usr/bin/env python3
"""يعدّل إضافة التعرّف على الصوت (@capacitor-community/speech-recognition) قبل بناء أندرويد:
١) جلسة مقطّعة (أندرويد 13+): لا تنتهي الجلسة عند الوقفات، ويتراكم النص عبر المقاطع.
٢) نافذة صمت أطول (5 ثوانٍ) ومدة دنيا طويلة.
٣) عند أي خطأ يُرسَل حدث «stopped» ليعيد التطبيق الاستماع فوراً (كان الخطأ يُبتلع بصمت).
يفشل البناء (assert) إن تغيّر مصدر الإضافة ولم تنطبق نقاط الإدراج."""
import sys
F = 'node_modules/@capacitor-community/speech-recognition/android/src/main/java/com/getcapacitor/community/speechrecognition/SpeechRecognition.java'
if len(sys.argv) > 1: F = sys.argv[1]
s = open(F, encoding='utf-8').read()
def put(anchor, new, name):
    global s
    assert s.count(anchor) == 1, 'نقطة الإدراج مفقودة: ' + name
    s = s.replace(anchor, new)
a = 'intent.putExtra("android.speech.extra.DICTATION_MODE", partialResults);'
put(a, a + '''
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 5000L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 5000L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60000L);
        if (Build.VERSION.SDK_INT >= 33) { intent.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, true); }''', 'dictation')
b = '        public void onError(int error) {\n            SpeechRecognition.this.stopListening();'
put(b, '''        public void onError(int error) {
            try { JSObject st = new JSObject(); st.put("status", "stopped"); SpeechRecognition.this.notifyListeners(LISTENING_EVENT, st); } catch (Exception ignored) {}
            SpeechRecognition.this.stopListening();''', 'onError')
d = '''        public void setPartialResults(boolean partialResults) {
            this.partialResults = partialResults;
        }'''
put(d, d + '''

        private String segAcc = "";

        @Override
        public void onSegmentResults(Bundle segmentResults) {
            try {
                ArrayList<String> m = segmentResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (m != null && m.size() > 0) {
                    segAcc = (segAcc + " " + m.get(0)).trim();
                    ArrayList<String> one = new ArrayList<>();
                    one.add(segAcc);
                    JSObject ret = new JSObject();
                    ret.put("matches", new JSArray(one));
                    notifyListeners("partialResults", ret);
                }
            } catch (Exception ignored) {}
        }

        @Override
        public void onEndOfSegmentedSession() {
            bridge.getWebView().post(() -> {
                try {
                    SpeechRecognition.this.lock.lock();
                    SpeechRecognition.this.listening(false);
                    JSObject ret = new JSObject();
                    ret.put("status", "stopped");
                    SpeechRecognition.this.notifyListeners(LISTENING_EVENT, ret);
                } finally {
                    SpeechRecognition.this.lock.unlock();
                }
            });
        }''', 'segmented')
e = '''            ArrayList<String> matches = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            JSArray matchesJSON = new JSArray(matches);'''
put(e, '''            ArrayList<String> matches = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (matches != null && segAcc.length() > 0) { ArrayList<String> adj = new ArrayList<>(); for (String x : matches) adj.add((segAcc + " " + x).trim()); matches = adj; }
            JSArray matchesJSON = new JSArray(matches);''', 'partial')
open(F, 'w', encoding='utf-8').write(s)
print('patched ok')
