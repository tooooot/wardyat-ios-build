import { L, DIR } from '@/i18n/L';
import { useState } from 'react';
import { FileUp } from 'lucide-react';
import type { CompanyStub } from '@/utils/companyStub';
import type { PaySettings } from '@/utils/payPeriod';
import { compareStub, parseStubItems, type ParsedStub } from '@/utils/stubImport';
import { readPdfItems } from '@/utils/stubPdf';

const f = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** رفع كعب الشركة (PDF) ومقارنته بتقدير التطبيق للفترة نفسها. الملف يُقرأ على الجهاز ولا يُرسل لأي مكان. */
export function StubImportPanel({ appStubFor, onUpdateSettings }: {
  appStubFor: (periodEnding: string) => CompanyStub | null;
  settings: PaySettings;
  onUpdateSettings: (patch: Partial<PaySettings>) => void;
}) {
  const [st, setSt] = useState<ParsedStub | null>(null);
  const [app, setApp] = useState<CompanyStub | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setMsg(''); setSt(null); setApp(null);
    try {
      const { items, width } = await readPdfItems(file);
      const parsed = parseStubItems(items, width);
      if (!parsed) { setMsg(L("لم أستطع قراءة الملف. تأكد أنه كعب الراتب الرسمي بصيغة PDF وليس صورة.")); return; }
      setSt(parsed);
      setApp(appStubFor(parsed.periodEnding));
    } catch { setMsg(L("تعذّرت قراءة الملف.")); } finally { setBusy(false); }
  };

  const cmp = st && app ? compareStub(st, app) : null;
  const tone = (d: number) => (Math.abs(d) < 0.05 ? 'text-muted-foreground' : 'font-bold text-destructive');

  return (
    <div data-testid="stub-import" className="space-y-3 rounded-2xl border border-border bg-card p-4 text-sm">
      <div className="font-bold">{L("قارن كعبك الرسمي بالتطبيق")}</div>
      <p className="text-xs text-muted-foreground">{L("اختر ملف كعب الراتب (PDF). يُقرأ داخل هاتفك فقط ولا يُرفع لأي مكان.")}</p>
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border px-3 py-3 text-xs font-bold">
        <FileUp className="h-4 w-4" />{busy ? L("جارٍ القراءة…") : L("اختيار ملف الكعب")}
        <input data-testid="stub-import-file" type="file" accept="application/pdf" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {msg && <div className="text-xs text-destructive">{msg}</div>}
      {st && (
        <div className="space-y-2" dir="ltr">
          <div className="text-xs text-muted-foreground">Period Ending: {st.periodEnding}</div>
          {!app || !cmp ? (
            <div dir={DIR} className="text-xs text-destructive">{L("لا أستطيع تقدير هذه الفترة؛ أدخل البيسك أولاً.")}</div>
          ) : (
            <>
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 text-[11px] font-bold text-muted-foreground"><span>Item</span><span>Stub</span><span>App</span><span>Diff</span></div>
              {cmp.rows.map((r) => (
                <div key={r.label} className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 text-[12px]">
                  <span>{r.label}</span><span>{f(r.stub)}</span><span>{f(r.app)}</span><span className={tone(r.diff)}>{r.diff > 0 ? '+' : ''}{f(r.diff)}</span>
                </div>
              ))}
              {cmp.unmodeled.map((u) => (
                <div key={u.label} className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 text-[12px] text-muted-foreground">
                  <span>{u.label}</span><span>{f(u.amount)}</span><span>—</span><span>not modeled</span>
                </div>
              ))}
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 border-t border-border pt-1 text-[12px] font-bold">
                <span>Net Pay</span><span>{f(cmp.net.stub)}</span><span>{f(cmp.net.app)}</span><span className={tone(cmp.net.diff)}>{cmp.net.diff > 0 ? '+' : ''}{f(cmp.net.diff)}</span>
              </div>
              {cmp.net.note && <div dir={DIR} className="text-[11px] text-muted-foreground">{cmp.net.note}{L(". الفرق في الصافي يشملها.")}</div>}
            </>
          )}
          <div dir={DIR} className="flex flex-wrap gap-2 pt-1">
            {st.vacationDays != null && (
              <button type="button" data-testid="stub-use-vacation" className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold"
                onClick={() => { onUpdateSettings({ vacationBalance: st.vacationDays }); setMsg(L("حُفظ رصيد الإجازة {0} يوماً.", st.vacationDays)); }}>
                {L("استخدم رصيد الإجازة (")}{st.vacationDays})
              </button>
            )}
            {st.hopBalance && (
              <button type="button" data-testid="stub-use-loan" className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold"
                onClick={() => { onUpdateSettings({ homeLoanBalance: st.hopBalance }); setMsg(L("حُفظ رصيد قرض الإسكان.")); }}>
                {L("استخدم رصيد القرض (")}{f(st.hopBalance.amount)})
              </button>
            )}
          </div>
          {msg && <div dir={DIR} className="text-xs text-primary">{msg}</div>}
        </div>
      )}
    </div>
  );
}
