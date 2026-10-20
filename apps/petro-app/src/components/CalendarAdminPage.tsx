import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { HolidaysSection, ShiftOffsetsSection } from '@/components/AdminHub';

function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(id === 'holidays');
  return (
    <div data-testid={`cal-sec-${id}`} className="rounded-2xl border border-border bg-card">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-right">
        <span className="font-bold text-foreground">{title}</span>
        <span className="text-xs text-muted-foreground">{open ? 'إخفاء' : 'فتح'}</span>
      </button>
      {open && <div className="space-y-3 border-t border-border p-4">{children}</div>}
    </div>
  );
}

/** شاشة محرر المواعيد (والمدير): العطل والمناسبات + إزاحة دورة الورديات. لا ترى لاعبين ولا أدواراً. */
export function CalendarAdminPage({ onBack }: { onBack: () => void }) {
  return (
    <div data-testid="calendar-admin" dir="rtl" className="space-y-3">
      <button onClick={onBack} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
        <ChevronRight className="h-4 w-4" /><span className="text-sm">رجوع</span>
      </button>
      <h1 className="text-xl font-bold text-foreground">🗓️ المواعيد والأعياد</h1>
      <Block id="holidays" title="العطل الرسمية والمناسبات والأعياد"><HolidaysSection /></Block>
      <Block id="shifts" title="إزاحة دورة الورديات"><ShiftOffsetsSection /></Block>
    </div>
  );
}
