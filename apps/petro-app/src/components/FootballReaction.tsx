import { L } from '@/i18n/L';
import { useEffect, useRef, useState } from 'react';

export type Reaction = 'goal' | 'miss';

const COPY: Record<Reaction, { src: string; title: string; sub: string; emoji: string; bg: string }> = {
  goal: { src: '/football/goal.mp4', title: L("هدف! 🎉"), sub: L("تم تسجيلك، نراك في الملعب"), emoji: '⚽🥅', bg: 'from-emerald-600 to-green-900' },
  miss: { src: '/football/miss.mp4', title: L("فاتتنا الفرصة!"), sub: L("لعلها في المرة القادمة"), emoji: '😩', bg: 'from-slate-600 to-slate-900' },
};
const WAIT_SRC = '/football/wait.mp4';
/** إن لم يصل الرد خلال هذه المدة نُغلق دون نتيجة (الخطأ يظهر في toast من الصفحة) */
const MAX_WAIT_MS = 14000;

/**
 * ملء الشاشة بعد ضغط اللاعب: أولاً فيديو «الترقّب» (الفريق يترقب بقلق) يدور حتى يصل الرد،
 * ثم يظهر الفرح (kind=goal) أو الحزن (kind=miss). التبديل يتم عند نهاية دورة الترقّب الحالية
 * لأن فيديوهي النتيجة يبدآن من آخر إطار فيه (نفس الملعب والأوضاع).
 * kind = null يعني أن الرد لم يصل بعد. الملفات في public/football/{wait,goal,miss}.mp4؛ إن غاب أيّ منها
 * أو تعذّر تشغيله نعرض مشهداً بديلاً بالكود فلا تظهر شاشة فارغة أبداً.
 */
export function FootballReaction({ kind, onDone }: { kind: Reaction | null; onDone: () => void }) {
  const [showResult, setShowResult] = useState(false);
  const [waitFailed, setWaitFailed] = useState(false);
  const [resultFailed, setResultFailed] = useState(false);
  const waitRef = useRef<HTMLVideoElement>(null);
  const resultRef = useRef<HTMLVideoElement>(null);
  const kindRef = useRef(kind);
  kindRef.current = kind;

  // الرد وصل ولا فيديو ترقّب صالح: انتقل للنتيجة فوراً
  useEffect(() => { if (kind && waitFailed) setShowResult(true); }, [kind, waitFailed]);

  // لم يصل الرد أبداً: أغلق
  useEffect(() => {
    if (kind) return;
    const t = setTimeout(onDone, MAX_WAIT_MS);
    return () => clearTimeout(t);
  }, [kind, onDone]);

  // تشغيل الترقّب؛ الصوت يحتاج لمسة مستخدم وقد حصلت (ضغط الزر)، وإن رُفض نُشغّله صامتاً
  useEffect(() => {
    const v = waitRef.current;
    if (!v) return;
    v.play().catch(() => { v.muted = true; v.play().catch(() => setWaitFailed(true)); });
  }, []);

  useEffect(() => {
    if (!showResult) return;
    const v = resultRef.current;
    if (!v) return;
    v.play().catch(() => { v.muted = true; v.play().catch(() => setResultFailed(true)); });
  }, [showResult]);

  // النتيجة المعروضة تبقى مستقرة حتى لو تغيّر kind لاحقاً
  const [shown, setShown] = useState<Reaction | null>(null);
  useEffect(() => { if (showResult && !shown && kind) setShown(kind); }, [showResult, shown, kind]);

  // نهاية دورة الترقّب: إن وصل الرد انتقل للنتيجة وإلا أعد الدورة
  const onWaitEnded = () => {
    if (kindRef.current) { setShown(kindRef.current); setShowResult(true); return; }
    const v = waitRef.current;
    if (v) { v.currentTime = 0; v.play().catch(() => setWaitFailed(true)); }
  };

  // مشهد بديل للنتيجة: يُغلق بعد 4 ثوانٍ
  useEffect(() => {
    if (!(showResult && resultFailed)) return;
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [showResult, resultFailed, onDone]);

  const c = COPY[shown ?? kind ?? 'goal'];
  const waiting = !showResult;

  return (
    <div
      data-testid={waiting ? 'reaction-wait' : `reaction-${shown}`}
      role="dialog"
      aria-label={waiting ? L("لحظة الترقّب") : c.title}
      onClick={waiting ? (kind ? () => { setShown(kind); setShowResult(true); } : undefined) : onDone}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-b ${waiting ? 'from-slate-700 to-slate-950' : c.bg} text-white`}
    >
      {waiting ? (
        <>
          {!waitFailed ? (
            <video ref={waitRef} src={WAIT_SRC} playsInline preload="auto" onEnded={onWaitEnded} onError={() => setWaitFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="animate-pulse text-center text-7xl">⚽</div>
          )}
          <div className="relative z-10 mt-auto mb-24 w-full px-6 text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
            <div className="text-2xl font-extrabold">{L("لحظة…")}</div>
          </div>
        </>
      ) : (
        <>
          {!resultFailed ? (
            <video ref={resultRef} src={c.src} playsInline onEnded={onDone} onError={() => setResultFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className={`text-center space-y-4 ${shown === 'goal' ? 'animate-bounce' : 'animate-pulse'}`}>
              <div className="text-7xl">{c.emoji}</div>
            </div>
          )}
          <div className="relative z-10 mt-auto mb-24 w-full px-6 text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
            <div className="text-3xl font-extrabold">{c.title}</div>
            <div className="mt-1 text-base opacity-90">{c.sub}</div>
            <div className="mt-4 text-xs opacity-70">{L("المس الشاشة للإغلاق")}</div>
          </div>
        </>
      )}
    </div>
  );
}
