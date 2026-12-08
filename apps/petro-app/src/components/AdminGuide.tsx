import { L } from '@/i18n/L';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, CircleAlert, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { TabType } from '@/components/BottomNav';

const db = supabase as any;
const GROUPS = ['A', 'B', 'C', 'D'];

export type GuideTarget = { section: string } | { tab: TabType };

export interface Task {
  id: string;
  title: string;
  /** سبب الأهمية، سطر واحد */
  why: string;
  done: boolean;
  /** ما ينقص بالتحديد */
  detail: string;
  cta: string;
  target: GuideTarget;
}

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

export async function loadAdminTasks(): Promise<Task[]> {
  const nextYear = new Date().getFullYear() + 1;
  const [cal, hol, caps, fields, gath, players, rules, nyHol, nySchool, citizen] = await Promise.all([
    db.from('payroll_calendar').select('period_end, stub_date, salary_date').gte('period_end', today()).order('period_end').limit(3),
    db.from('public_holidays').select('id').gte('end_date', today()).lte('start_date', plusDays(120)).limit(1),
    db.rpc('list_captains'),
    db.from('football_fields').select('id'),
    db.from('football_gatherings').select('id').eq('status', 'active').gte('gathering_time', new Date().toISOString()).limit(1),
    db.rpc('admin_players'),
    db.from('payroll_rules').select('id').eq('id', 'default').maybeSingle(),
    db.from('public_holidays').select('id').gte('start_date', `${nextYear}-01-01`).lte('start_date', `${nextYear}-12-31`).neq('type', 'school').neq('type', 'citizen_account').limit(1),
    db.from('public_holidays').select('id').eq('type', 'school').gte('end_date', today()).lte('start_date', plusDays(400)).limit(1),
    db.from('public_holidays').select('id').eq('type', 'citizen_account').gte('end_date', today()).lte('start_date', plusDays(200)).limit(1),
  ]);

  const tasks: Task[] = [];

  const next = (cal.data ?? [])[0] as { period_end: string; stub_date: string | null; salary_date: string | null } | undefined;
  const calDays = next ? Math.round((new Date(next.period_end).getTime() - Date.now()) / 86400000) : null;
  const calOk = !!next && !!next.salary_date && !!next.stub_date;
  tasks.push({
    id: 'payroll', title: L("مواعيد الرواتب القادمة"), why: L("كل موظف يبني عدّاده وكعب راتبه عليها"),
    done: calOk,
    detail: !next ? L("لا يوجد قفل الراتب قادم معلن — أضف مواعيد هذا الشهر") : !calOk ? L("قفل الراتب القادم ينقصه موعد الراتب أو كعب الراتب") : L("أقرب قفل راتب بعد {0} يوم، مكتمل", calDays),
    cta: L("افتح مواعيد الرواتب"), target: { section: 'holidays' },
  });

  tasks.push({
    id: 'holidays', title: L("العطل الرسمية القادمة"), why: L("تظهر في تقويم الجميع وتدخل في حساب العمل الإضافي"),
    done: (hol.data ?? []).length > 0,
    detail: (hol.data ?? []).length ? L("عطل الأربعة أشهر القادمة مسجّلة") : L("لا عطلة مسجّلة خلال ١٢٠ يوماً — انسخ عطل السنة الماضية وراجعها"),
    cta: L("افتح العطل"), target: { section: 'holidays' },
  });

  tasks.push({
    id: 'nextyear', title: L("أعياد ومناسبات {0}", nextYear), why: L("يراها الجميع في «العداد» مبكراً ويخططون عليها"),
    done: (nyHol.data ?? []).length > 0,
    detail: (nyHol.data ?? []).length ? L("مسجّلة لسنة {0}", nextYear) : L("لا شيء مسجّل لسنة {0} — أضف الأعياد والمناسبات أو انسخها من هذه السنة وراجع التواريخ", nextYear),
    cta: L("افتح الأعياد والمناسبات"), target: { section: 'holidays' },
  });

  tasks.push({
    id: 'school', title: L("الإجازات المدرسية القادمة"), why: L("تظهر في «العداد» وتقويم الجميع"),
    done: (nySchool.data ?? []).length > 0,
    detail: (nySchool.data ?? []).length ? L("مسجّلة") : L("لا إجازة مدرسية مسجّلة للفترة القادمة — أضفها بنوع «مدرسية»"),
    cta: L("أضف الإجازات المدرسية"), target: { section: 'holidays' },
  });

  tasks.push({
    id: 'citizen', title: L("مواعيد حساب المواطن"), why: L("موعد يترقبه الجميع في «العداد»"),
    done: (citizen.data ?? []).length > 0,
    detail: (citizen.data ?? []).length ? L("مسجّلة") : L("لا موعد حساب مواطن قادم — أضفه بنوع «حساب المواطن»"),
    cta: L("أضف موعد حساب المواطن"), target: { section: 'holidays' },
  });

  const capRows = ((caps.data ?? []) as { shift_group: string | null; kind: string; active: boolean }[]).filter((c) => c.active && c.kind === 'captain');
  const covered = new Set<string>();
  capRows.forEach((c) => { if (c.shift_group) covered.add(c.shift_group); else GROUPS.forEach((g) => covered.add(g)); });
  const missing = GROUPS.filter((g) => !covered.has(g));
  tasks.push({
    id: 'captains', title: L("كابتن لكل وردية"), why: L("الكابتن هو من يُنشئ التجمّعات ويُحيي الكورة"),
    done: missing.length === 0,
    detail: missing.length ? L("لا كابتن للمجموعات: {0} — ادعُ زميلاً من كل مجموعة بإيميله", missing.join('، ')) : L("كل المجموعات الأربع لها كابتن"),
    cta: L("عيّن كباتن"), target: { section: 'team' },
  });

  const hasField = (fields.data ?? []).length > 0;
  tasks.push({
    id: 'fields', title: L("ملعب واحد على الأقل"), why: L("بدون ملعب لا تجمّعات ولا تنبيهات"),
    done: hasField, detail: hasField ? L("الملاعب مضافة") : L("أضف ملعب بترو رابغ"), cta: L("أضف ملعباً"), target: { section: 'fields' },
  });

  const plist = (players.error ? [] : (players.data ?? [])) as { has_push: boolean; field_ids: string[] }[];
  const withPush = plist.filter((p) => p.has_push).length;
  const pushOk = plist.length > 0 && withPush / plist.length >= 0.5;
  tasks.push({
    id: 'players', title: L("لاعبون بتنبيهات مفعّلة"), why: L("من لا يفعّل التنبيه لا تصله دعوة التجمّع"),
    done: pushOk,
    detail: plist.length === 0 ? L("لا لاعبين مسجّلين بعد — شارك رابط التطبيق في قروب الدوام") : L("{0} من {1} فعّلوا التنبيهات{2}", withPush, plist.length, pushOk ? '' : L(" — ذكّرهم من القروب بتفعيلها")),
    cta: L("اللاعبون"), target: { section: 'players' },
  });

  const hasGather = (gath.data ?? []).length > 0;
  tasks.push({
    id: 'gathering', title: L("تجمّع قادم للكورة"), why: L("التجمّع المنتظم هو ما يعيد الناس للكورة"),
    done: hasGather, detail: hasGather ? L("يوجد تجمّع نشط قادم") : L("لا تجمّع قادم — افتح الكورة واختر من «أفضل الأوقات»"),
    cta: L("افتح الكورة"), target: { tab: 'football' },
  });

  tasks.push({
    id: 'rules', title: L("قواعد الراتب (بدلات وخصومات)"), why: L("تُبنى عليها أرقام كعب الراتب عند الجميع"),
    done: !!rules.data, detail: rules.data ? L("محفوظة") : L("لم تُحفظ بعد — راجعها واحفظها مرة واحدة"),
    cta: L("افتح القواعد"), target: { section: 'payroll' },
  });

  // غير المنجز أولاً بترتيب الأهمية الموضوع أعلاه
  return [...tasks.filter((t) => !t.done), ...tasks.filter((t) => t.done)];
}

/** عدد المهام المفتوحة للمسؤول (النقطة الحمراء على «حسابي»)؛ 0 لغير المدير أو عند الفشل */
export function useAdminTodo(enabled: boolean, refreshKey: unknown = 0): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) { setN(0); return; }
    let live = true;
    loadAdminTasks().then((t) => { if (live) setN(t.filter((x) => !x.done).length); }).catch(() => { if (live) setN(0); });
    return () => { live = false; };
  }, [enabled, refreshKey]);
  return n;
}

/** «مهامك» — أول ما يراه المدير: ما ينقص بالتحديد، وزر واحد لكل خطوة */
export function AdminGuide({ onGo }: { onGo: (t: GuideTarget) => void }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try { setTasks(await loadAdminTasks()); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (failed) return <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">{L("تعذّر تحميل المهام.")}{' '}<button className="text-primary font-semibold" onClick={load}>{L("أعد المحاولة")}</button></div>;
  if (!tasks) return <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{L("أجهّز مهامك…")}</div>;

  const open = tasks.filter((t) => !t.done);
  const first = open[0];
  const doneCount = tasks.length - open.length;

  return (
    <div data-testid="admin-guide" className="space-y-3">
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{L("مهامك كمدير")}</span><span data-testid="guide-progress">{doneCount}{' '}{L("من")}{' '}{tasks.length}{' '}{L("منجزة")}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(doneCount / tasks.length) * 100}%` }} /></div>
        {first ? (
          <div data-testid="guide-next" className="pt-1">
            <div className="text-xs font-semibold text-primary">{L("الخطوة التالية")}</div>
            <div className="text-base font-bold text-foreground">{first.title}</div>
            <div className="text-sm text-muted-foreground leading-relaxed">{first.detail}</div>
            <button onClick={() => onGo(first.target)} className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground active:scale-[0.99]">
              {first.cta}<ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div data-testid="guide-alldone" className="flex items-center gap-2 pt-1 text-sm font-semibold text-emerald-600"><CheckCircle2 className="h-5 w-5" />{L("كل شيء جاهز — لا شيء ينتظرك اليوم.")}</div>
        )}
      </div>

      {open.length > 1 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-muted-foreground">{L("بعدها")}</div>
          {open.slice(1).map((t) => (
            <button key={t.id} onClick={() => onGo(t.target)} className="flex w-full items-center gap-2 rounded-xl border border-border bg-card p-3 text-start">
              <CircleAlert className="h-4 w-4 shrink-0 text-red-500" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">{t.title}</span>
                <span className="block text-[11px] text-muted-foreground">{t.detail}</span>
              </span>
              <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}

      {doneCount > 0 && (
        <details className="rounded-xl border border-border bg-card/50 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">{L("المنجز (")}{doneCount})</summary>
          <ul className="mt-2 space-y-1">
            {tasks.filter((t) => t.done).map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-xs"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /><span className="font-semibold">{t.title}</span><span className="text-muted-foreground">— {t.detail}</span></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
