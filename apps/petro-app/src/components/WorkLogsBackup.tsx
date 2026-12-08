import { L } from '@/i18n/L';
import { useRef } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { WorkLogMap } from '@/utils/workLogs';
import { buildBackup, mergeRestore, parseBackup, toCsv } from '@/utils/workLogsBackup';

interface Props { logs: WorkLogMap; onRestore: (next: WorkLogMap) => void }

/** يشارك الملف عبر ورقة المشاركة (واتساب/بريد/ملفات) وإلا ينزّله */
async function deliver(name: string, mime: string, text: string) {
  const file = new File([text], name, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    if (nav.canShare?.({ files: [file] })) { await nav.share({ files: [file], title: name }); return; }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return; // أغلق المستخدم الورقة
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function WorkLogsBackup({ logs, onRestore }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const n = Object.keys(logs).length;
  const stamp = new Date().toISOString().slice(0, 10);

  const run = (fn: () => Promise<void>) => fn().catch(() => toast({ title: L("تعذّر التصدير"), variant: 'destructive' }));

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const r = parseBackup(await f.text());
    if (input.current) input.current.value = '';
    if ('error' in r) { toast({ title: r.error, variant: 'destructive' }); return; }
    const ok = r as { logs: WorkLogMap; skipped: number };
    const { merged, added, updated } = mergeRestore(logs, ok.logs);
    onRestore(merged);
    toast({ title: L("تمت الاستعادة: {0} يوم جديد، {1} محدَّث{2}", added, updated, ok.skipped ? L("، {0} تالف تُجوهل", ok.skipped) : '') });
  };

  const btn = 'w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-bold active:scale-95 transition-transform disabled:opacity-40';
  return (
    <div className="space-y-2" data-testid="worklogs-backup">
      <h3 className="text-lg font-semibold text-foreground">{L("سجل العمل الإضافي: نسخة احتياطية")}</h3>
      <p className="text-xs text-muted-foreground">
        {L("السجل محفوظ على هذا الجهاز فقط ويضيع إن حُذف التطبيق أو تغيّر الجوال. صدّره دورياً وأرسله لبريدك (تاريخ البريد ختم زمني مستقل).")}{' '}{n}{' '}{L("يوم مسجّل.")}
      </p>
      <button className={btn} disabled={!n} onClick={() => run(() => deliver(`petro-overtime-${stamp}.json`, 'application/json', JSON.stringify(buildBackup(logs), null, 2)))}>
        <Download className="w-4 h-4" />{' '}{L("نسخة احتياطية (JSON) للاستعادة")}
      </button>
      <button className={btn} disabled={!n} onClick={() => run(() => deliver(`petro-overtime-${stamp}.csv`, 'text/csv', toCsv(logs)))}>
        <FileSpreadsheet className="w-4 h-4" />{' '}{L("تصدير جدول (CSV) للإكسل")}
      </button>
      <button className={btn} onClick={() => input.current?.click()}>
        <Upload className="w-4 h-4" />{' '}{L("استعادة من ملف نسخة احتياطية")}
      </button>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <p className="text-[11px] text-muted-foreground">{L("الاستعادة تدمج ولا تمسح: لا يُستبدل يوم إلا بنسخة أحدث تعديلاً.")}</p>
    </div>
  );
}
