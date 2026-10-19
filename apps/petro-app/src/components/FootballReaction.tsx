import { useEffect, useRef, useState } from 'react';

export type Reaction = 'goal' | 'miss';

const COPY: Record<Reaction, { src: string; title: string; sub: string; emoji: string; bg: string }> = {
  goal: { src: '/football/goal.mp4', title: 'هدف! 🎉', sub: 'تم تسجيلك، نشوفك في الملعب', emoji: '⚽🥅', bg: 'from-emerald-600 to-green-900' },
  miss: { src: '/football/miss.mp4', title: 'ضاعت منا!', sub: 'إن شاء الله المرة الجاية', emoji: '😩', bg: 'from-slate-600 to-slate-900' },
};

/**
 * ملء الشاشة بعد الرد: فيديو الملعب (يفرح اللاعبون إن وافق، ويحزنون إن اعتذر).
 * ملفا الفيديو في public/football/{goal,miss}.mp4؛ إن لم يوجدا أو تعذّر تشغيلهما نعرض مشهداً بديلاً
 * بالكود فلا تظهر شاشة فارغة أبداً.
 */
export function FootballReaction({ kind, onDone }: { kind: Reaction; onDone: () => void }) {
  const c = COPY[kind];
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);

  // يُغلق وحده: بعد انتهاء الفيديو، أو 4 ثوانٍ للمشهد البديل
  useEffect(() => {
    if (!failed) return;
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [failed, onDone]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // الصوت يحتاج لمسة مستخدم وقد حصلت (ضغط الزر)؛ إن رُفض نُشغّله صامتاً
    v.play().catch(() => { v.muted = true; v.play().catch(() => setFailed(true)); });
  }, []);

  return (
    <div
      data-testid={`reaction-${kind}`}
      role="dialog"
      aria-label={c.title}
      onClick={onDone}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-b ${c.bg} text-white`}
    >
      {!failed ? (
        <video
          ref={ref}
          src={c.src}
          playsInline
          onEnded={onDone}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className={`text-center space-y-4 ${kind === 'goal' ? 'animate-bounce' : 'animate-pulse'}`}>
          <div className="text-7xl">{c.emoji}</div>
        </div>
      )}
      <div className="relative z-10 mt-auto mb-24 w-full px-6 text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
        <div className="text-3xl font-extrabold">{c.title}</div>
        <div className="mt-1 text-base opacity-90">{c.sub}</div>
        <div className="mt-4 text-xs opacity-70">المس الشاشة للإغلاق</div>
      </div>
    </div>
  );
}
