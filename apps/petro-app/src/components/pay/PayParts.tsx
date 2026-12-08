import { L } from '@/i18n/L';
import { ReactNode, useState } from 'react';
import { ChevronDown, LucideIcon } from 'lucide-react';

/** بطاقة الرأس (على طراز تطبيقات البنوك): الصافي الحالي كبيراً والمتوقع صغيراً */
export function HeroCard({ label, value, projected, period, progress, progressLabel, chips }: {
  label: string; value: string; projected?: string; period: string; progress: number; progressLabel: string;
  chips: { label: string; value: string }[];
}) {
  return (
    <div data-testid="earned" className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-5 text-white shadow-lg">
      <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-12 right-6 h-32 w-32 rounded-full bg-white/5" />
      <div className="relative space-y-3">
        <div className="flex items-center justify-between text-xs text-white/80">
          <span>{label}</span>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5">{period}</span>
        </div>
        <div className="text-4xl font-extrabold tracking-tight" data-testid="hero-value">{value}</div>
        {projected && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs">
            <span className="text-white/80">{L("المتوقع نهاية الفترة")}</span>
            <b>{projected}</b>
          </div>
        )}
        <div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} />
          </div>
          <div className="mt-1 text-[11px] text-white/75">{progressLabel}</div>
        </div>
        {chips.length > 0 && (
          <div className="grid grid-cols-3 gap-2 pt-1">
            {chips.map((c) => (
              <div key={c.label} className="rounded-xl bg-white/10 px-2 py-1.5 text-center">
                <div className="text-[10px] text-white/70">{c.label}</div>
                <div className="text-xs font-bold">{c.value}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function QuickStat({ icon: Icon, label, value, sub, tone = 'default' }: { icon: LucideIcon; label: string; value: string; sub: string; tone?: 'default' | 'accent' }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-sm">
      <div className={`mb-2 flex h-8 w-8 items-center justify-center rounded-xl ${tone === 'accent' ? 'bg-primary/15 text-primary' : 'bg-secondary text-foreground/70'}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="text-xl font-bold leading-none">{value}</div>
      <div className="mt-1 text-[11px] font-semibold">{label}</div>
      <div className="text-[10px] text-muted-foreground">{sub}</div>
    </div>
  );
}

/** قسم بطاقات (الدخل / الخصومات) مع المجموع في الرأس */
export function Section({ title, total, tone, children, testid }: { title: string; total: string; tone: 'in' | 'out'; children: ReactNode; testid?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" data-testid={testid}>
      <div className={`flex items-center justify-between px-4 py-3 ${tone === 'in' ? 'bg-emerald-500/10' : 'bg-rose-500/10'}`}>
        <span className="text-sm font-bold">{title}</span>
        <span className={`text-sm font-extrabold ${tone === 'in' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{total}</span>
      </div>
      <div className="divide-y divide-border/60">{children}</div>
    </div>
  );
}

/** سطر بند: اضغط عليه لتعرف من أين أتى الرقم */
export function ExplainRow({ icon: Icon, title, subtitle, value, soon, tone, explain }: {
  icon: LucideIcon; title: string; subtitle?: string; value: string; soon?: string; tone: 'in' | 'out'; explain: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-start active:bg-secondary/50">
        <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full ${tone === 'in' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'}`}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          {subtitle && <span className="block truncate text-[11px] text-muted-foreground">{subtitle}</span>}
        </span>
        <span className="text-end">
          <span className={`block text-sm font-bold ${tone === 'in' ? '' : 'text-rose-600 dark:text-rose-400'}`}>{value}</span>
          {soon && soon !== value && <span className="block text-[10px] text-muted-foreground" data-testid="line-soon">{L("المتوقع")}{' '}{soon}</span>}
        </span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mx-4 mb-3 rounded-xl bg-secondary/50 p-3 text-[12px] leading-relaxed text-foreground/85" data-testid="explain">
          <div className="mb-1 text-[11px] font-bold text-primary">{L("من أين جاء هذا الرقم؟")}</div>
          {explain}
        </div>
      )}
    </div>
  );
}

export function InfoCard({ title, children, testid }: { title: string; children: ReactNode; testid?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm" data-testid={testid}>
      <div className="mb-2 text-sm font-bold">{title}</div>
      {children}
    </div>
  );
}

/** بطاقة قابلة للطي (للشروحات الطويلة) */
export function Collapsible({ title, children, testid }: { title: string; children: ReactNode; testid?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm" data-testid={testid}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between px-4 py-3 text-start">
        <span className="text-sm font-bold">{title}</span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-border/60 px-4 py-3 text-[12px] leading-relaxed">{children}</div>}
    </div>
  );
}
