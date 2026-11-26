import { format, parseISO } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { StubSnapshot } from '@/hooks/useStubArchive';
import { toArabicNumerals } from '@/utils/shiftCalculator';

const ad = (t: string) => t.replace(/\d/g, (c) => '٠١٢٣٤٥٦٧٨٩'[+c]);
const n = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (x: number | null | undefined) => (x == null ? '—' : `${n(x)} ريال`);
const d = (k: string) => format(parseISO(k), 'd MMMM yyyy', { locale: ar });

/** كشف الراتب التقديري لفترة منتهية: يُصدر تلقائياً بعد قفل الراتب ويُحفظ كما هو */
export function StubDocument({ snap, onClose }: { snap: StubSnapshot | null; onClose: () => void }) {
  if (!snap) return null;
  const lines = snap.lines ?? [];
  const ins = lines.filter((l) => l.kind === 'in');
  const outs = lines.filter((l) => l.kind === 'out');
  const totalIn = ins.reduce((a, l) => a + l.amount, 0);
  const totalOut = outs.reduce((a, l) => a + l.amount, 0);

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-3xl p-0">
        <div id="stub-doc" className="space-y-4 p-5" data-testid="stub-doc">
          <SheetHeader className="text-right">
            <SheetTitle className="text-lg font-extrabold">كشف الفترة</SheetTitle>
            <div className="text-xs text-muted-foreground">الفترة {d(snap.from)} – {d(snap.to)} · صدر {format(parseISO(snap.savedAt), 'd MMMM yyyy', { locale: ar })}</div>
          </SheetHeader>

          <div className="rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-4 text-white">
            <div className="text-xs text-white/80">صافي الفترة</div>
            <div className="text-3xl font-extrabold" data-testid="doc-net">{money(snap.net)}</div>
            <div className="mt-1 text-[11px] text-white/75">{n(snap.days)} يوم دوام · {n(snap.overtimeHours)} ساعة عمل إضافي{snap.seventhHours > 0 ? ` · سابع ${n(snap.seventhHours)} ساعة` : ''}</div>
          </div>

          {lines.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-3 text-sm">هذا الكشف قديم ولا يحوي تفصيل البنود. إجمالي الدخل {money(snap.gross)} وصافيه {money(snap.net)}.</div>
          ) : (<>
            <Table title="الدخل" tone="in" rows={ins} total={totalIn} />
            <Table title="الخصومات" tone="out" rows={outs} total={totalOut} />
          </>)}

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            هذا كشف تقديري صنعه التطبيق مما سجّلتَه أنت، وليس مستنداً رسمياً من الشركة. كعب الراتب الرسمي هو المرجع. أي ملاحظة راجع فيها المبرمج.
          </p>

        </div>
      </SheetContent>
    </Sheet>
  );
}

function Table({ title, tone, rows, total }: { title: string; tone: 'in' | 'out'; rows: { title: string; sub?: string; amount: number }[]; total: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      <div className={`flex justify-between px-4 py-2.5 text-sm font-bold ${tone === 'in' ? 'bg-emerald-500/10' : 'bg-rose-500/10'}`}>
        <span>{title}</span><span className={tone === 'in' ? 'text-emerald-600' : 'text-rose-600'}>{tone === 'out' ? '− ' : ''}{money(total)}</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center justify-between border-t border-border/60 px-4 py-2 text-sm">
          <span>{r.title}{r.sub && <span className="block text-[10px] text-muted-foreground">{ad(r.sub)}</span>}</span>
          <b className={tone === 'out' ? 'text-rose-600' : ''}>{tone === 'out' ? '− ' : ''}{money(r.amount)}</b>
        </div>
      ))}
    </div>
  );
}
