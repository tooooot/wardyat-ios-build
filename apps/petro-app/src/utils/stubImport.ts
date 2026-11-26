/** قراءة كعب الراتب الرسمي (PDF بطبقة نصية) ومقارنته بتقدير التطبيق — دوال نقية، كل شيء على الجهاز */
import type { CompanyStub } from './companyStub';

export interface TextItem { str: string; x: number; y: number }
export interface StubLine { label: string; amount: number }
export interface ParsedStub {
  periodEnding: string; // yyyy-MM-dd
  paidHours: number | null;
  premiumHours: number | null;
  premiumHoursRetro: number | null;
  vacationDays: number | null;
  comp: StubLine[];
  ded: StubLine[];
  totalComp: number;
  totalDed: number;
  net: number;
  hopBalance: { amount: number; asOf: string } | null;
}

const AMT = /^[\d,]+\.\d\d-?$/;
const toNum = (s: string) => {
  const t = s.trim().replace(/,/g, '');
  const neg = t.endsWith('-');
  const v = parseFloat(neg ? t.slice(0, -1) : t);
  return Number.isFinite(v) ? (neg ? -v : v) : NaN;
};
const r2 = (x: number) => Math.round(x * 100) / 100;

/** pageWidth: عرض الصفحة بوحدات الـPDF؛ التصميم الرسمي عرضه 595 والعمود الأيمن يبدأ عند x≈300 */
export function parseStubItems(raw: TextItem[], pageWidth = 595): ParsedStub | null {
  const sc = 595 / pageWidth;
  const items = raw.map((i) => ({ s: i.str.trim(), x: i.x * sc, y: i.y * sc })).filter((i) => i.s);
  const text = items.map((i) => i.s).join(' ');
  const pe = /Period\s+Ending\s*:\s*(\d\d)\/(\d\d)\/(\d{4})/.exec(text);
  if (!pe) return null;

  // صفوف (الأعلى أولاً): نجمّع بالقرب في y
  const rows: { y: number; its: typeof items }[] = [];
  for (const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r.y - it.y) < 3);
    if (row) row.its.push(it); else rows.push({ y: it.y, its: [it] });
  }
  rows.forEach((r) => r.its.sort((a, b) => a.x - b.x));

  const comp: StubLine[] = [];
  const ded: StubLine[] = [];
  let started = false, totalsDone = false;
  let totalComp = NaN, totalDed = 0, net = NaN;
  for (const r of rows) {
    const line = r.its.map((i) => i.s).join(' ');
    if (!started) { if (line.startsWith('COMPENSATIONS')) started = true; continue; }
    if (line.startsWith('Total Compensations')) {
      const a = r.its.filter((i) => AMT.test(i.s)).map((i) => toNum(i.s));
      totalComp = a[0]; totalDed = a[1] ?? 0; totalDone(); continue;
    }
    if (totalsDone) {
      if (/^Net\b/.test(line)) { const a = r.its.filter((i) => AMT.test(i.s)); if (a.length) net = toNum(a[a.length - 1].s); break; }
      continue;
    }
    for (const [side, left] of [[comp, true], [ded, false]] as const) {
      const part = r.its.filter((i) => (left ? i.x < 300 : i.x >= 300));
      const am = part.filter((i) => AMT.test(i.s));
      if (am.length) side.push({ label: part.filter((i) => !AMT.test(i.s)).map((i) => i.s).join(' '), amount: toNum(am[am.length - 1].s) });
    }
  }
  function totalDone() { totalsDone = true; }
  if (!Number.isFinite(totalComp) || !Number.isFinite(net)) return null;

  const hours = (re: RegExp) => { const m = re.exec(text); return m ? toNum(m[1]) : null; };
  const vac = /Vacation days available for use:\s*(\d+)/.exec(text);
  const hop = /HOP Balance as of (\d\d)\/(\d\d)\/(\d{4})\s+([\d,]+\.\d\d)/.exec(text);
  const hopBalance: ParsedStub['hopBalance'] = hop ? { amount: toNum(hop[4]), asOf: `${hop[3]}-${hop[1]}-${hop[2]}` } : null;
  return {
    periodEnding: `${pe[3]}-${pe[1]}-${pe[2]}`,
    paidHours: hours(/Paid Hours\s+([\d,]+\.\d\d)/), premiumHours: hours(/Premium Hours\s+([\d,]+\.\d\d)/), premiumHoursRetro: hours(/Premium Hours- R\s+([\d,]+\.\d\d)/),
    vacationDays: vac ? Number(vac[1]) : null,
    comp, ded, totalComp, totalDed, net, hopBalance,
  };
}

export interface DiffRow { label: string; stub: number; app: number; diff: number; note?: string }

const NORM: Record<string, string> = {
  'Base Salary': 'Base Salary', 'Shift Premium': 'Shift Premium', 'Overtime': 'Overtime', 'Transportation allowance': 'Transportation allowance',
  'Housing Allowance': 'Housing allowance', 'GOSI': 'GOSI', 'SANED': 'SANED', 'Housing Loan Recovery': 'Housing Loan Recovery',
};
const sum = (l: StubLine[], label: string) => r2(l.filter((x) => x.label === label).reduce((t, x) => t + x.amount, 0));
const sumLike = (l: StubLine[], re: RegExp) => r2(l.filter((x) => re.test(x.label)).reduce((t, x) => t + x.amount, 0));

/** مقارنة بندٍ ببند: الكعب الفعلي ضد تقدير التطبيق. بنود «-Retro» وغير المنمذجة تُجمع في صف «غير محسوب في التطبيق». */
export function compareStub(st: ParsedStub, app: CompanyStub): { rows: DiffRow[]; unmodeled: StubLine[]; net: DiffRow } {
  const rows: DiffRow[] = [];
  const known = new Set(Object.keys(NORM));
  const pair = (label: string, side: 'comp' | 'ded') => {
    const a = side === 'comp' ? sum(st.comp, label) : sum(st.ded, label);
    const b = (side === 'comp' ? app.comp : app.ded).find((x) => x.label === (NORM[label] ?? label))?.amount ?? 0;
    if (a || b) rows.push({ label, stub: a, app: b, diff: r2(b - a) });
  };
  ['Base Salary', 'Shift Premium', 'Overtime', 'Transportation allowance', 'Housing Allowance'].forEach((l) => pair(l, 'comp'));
  ['GOSI', 'SANED', 'Housing Loan Recovery'].forEach((l) => pair(l, 'ded'));
  const unmodeled = [...st.comp.filter((x) => !known.has(x.label)), ...st.ded.filter((x) => !known.has(x.label)).map((x) => ({ label: x.label, amount: -x.amount }))];
  const retro = sumLike(st.comp, /-Retro$/);
  const net: DiffRow = { label: 'Net Pay', stub: st.net, app: app.net, diff: r2(app.net - st.net), note: retro ? 'الكعب فيه بنود Retro لا يحسبها التطبيق' : undefined };
  return { rows, unmodeled, net };
}
