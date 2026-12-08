import type { CompanyStub } from '@/utils/companyStub';

const f = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const BLUE = '#0000ff';
const RED = '#e8231a';

/** نسخة من تصميم كعب الشركة: ورقة بيضاء، خط Courier، عناوين زرقاء عريضة، بنود حمراء، حدود الجدول */
export function CompanyStubView({ cs, vacationDays }: { cs: CompanyStub; vacationDays?: number | null }) {
  const rows = Math.max(cs.comp.length, cs.ded.length, 1);
  const head = { color: BLUE, fontWeight: 700 } as const;
  const cell = { color: RED } as const;
  return (
    <div data-testid="company-stub" dir="ltr" className="overflow-x-auto rounded-md border border-black bg-white text-[11px] leading-5 text-black"
      style={{ fontFamily: "'Courier New', Courier, monospace" }}>
      <div className="min-w-[340px]">
        <div className="pt-2 text-center"><b>Rabigh Refining &amp; Petrochemical Company</b></div>
        <div className="text-center" style={head}>Earnings and Deductions Statement</div>
        <div className="py-2 text-center">Period Ending :{cs.periodEnding} <span className="text-[10px] text-neutral-500">(estimate)</span></div>
        <div className="px-2 pb-2">
          <div className="grid grid-cols-[1fr_auto] gap-x-6 pe-1">
            <span>Paid Hours</span><span>{f(cs.paidHours)}</span>
            {cs.premiumHours > 0 && (<><span>Premium Hours</span><span>{f(cs.premiumHours)}</span></>)}
          </div>
        </div>
        <div className="grid grid-cols-2 border-y border-black" style={head}>
          <div className="flex justify-between px-2 py-0.5"><span>COMPENSATIONS</span><span>AMOUNT</span></div>
          <div className="flex justify-between border-l border-black px-2 py-0.5"><span>DEDUCTIONS</span><span>AMOUNT</span></div>
        </div>
        <div className="grid grid-cols-2">
          <div className="px-2 py-1">
            {Array.from({ length: rows }, (_, i) => cs.comp[i] ? (
              <div key={i} className="flex justify-between" style={cell}><span>{cs.comp[i].label}</span><span>{f(cs.comp[i].amount)}</span></div>
            ) : <div key={i}>&nbsp;</div>)}
          </div>
          <div className="border-l border-black px-2 py-1">
            {Array.from({ length: rows }, (_, i) => cs.ded[i] ? (
              <div key={i} className="flex justify-between" style={cell}><span>{cs.ded[i].label}</span><span>{f(cs.ded[i].amount)}</span></div>
            ) : <div key={i}>&nbsp;</div>)}
          </div>
        </div>
        <div className="grid grid-cols-2 border-t border-black">
          <div className="flex justify-between px-2 py-1"><span>Total Compensations</span><span style={cell}>{f(cs.totalComp)}</span></div>
          <div className="border-l border-black px-2 py-1">
            <div className="flex justify-between"><span>Total Deductions</span><span style={cell}>{f(cs.totalDed)}</span></div>
            <div className="flex justify-between"><span>Net Pay</span><span style={cell}>{f(cs.net)}</span></div>
          </div>
        </div>
        {vacationDays != null && (
          <div className="border-t border-black px-2 py-1" style={cell}>Vacation days available for use:{vacationDays}</div>
        )}
        <div className="border-t border-black px-2 py-1 text-[10px]" style={cell}>
          Estimate from the app — not an official document.
        </div>
      </div>
    </div>
  );
}
