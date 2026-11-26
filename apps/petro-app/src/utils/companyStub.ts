/** كعب الراتب بصيغة الشركة (Earnings and Deductions Statement) من تقدير التطبيق — دالة نقية */
import type { PayEstimate, PaySettings, PeriodSummary } from './payPeriod';

export interface CompanyStubLine { label: string; amount: number }
export interface CompanyStub {
  periodEnding: string;
  paidHours: number;
  premiumHours: number;
  comp: CompanyStubLine[];
  ded: CompanyStubLine[];
  totalComp: number;
  totalDed: number;
  net: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function buildCompanyStub(s: PeriodSummary, e: PayEstimate, settings: PaySettings): CompanyStub {
  const ratio = e.allowFracTot;
  const a = e.allowanceFull;
  const comp: CompanyStubLine[] = [];
  const add = (list: CompanyStubLine[], label: string, v: number) => { if (v > 0.004) list.push({ label, amount: r2(v) }); };
  add(comp, 'Base Salary', (e.straightPayTotal ?? 0) + e.absenceDeductionTotal);
  add(comp, 'Shift Premium', a.shift * ratio);
  add(comp, 'Overtime', (e.overtimePay ?? 0) + (e.seventhPayTotal ?? 0));
  add(comp, 'Transportation allowance', a.transport * ratio);
  add(comp, 'Housing allowance', (a.housing + a.housingCompany) * ratio);
  add(comp, 'Hazard allowance', a.hazard * ratio);
  add(comp, 'Other allowances', e.allowances);
  const ded: CompanyStubLine[] = [];
  add(ded, 'GOSI', e.gosiTotal);
  add(ded, 'SANED', e.sanedTotal);
  add(ded, 'Housing Loan Recovery', e.homeLoan);
  add(ded, 'Company Housing', a.housingCompany * ratio);
  add(ded, 'Absence', e.absenceDeductionTotal);
  add(ded, 'Short Hours', e.shortDeduction);
  add(ded, 'Savings', e.savings);
  add(ded, 'Other deductions', e.deductions);
  const totalComp = r2(comp.reduce((t, l) => t + l.amount, 0));
  const totalDed = r2(ded.reduce((t, l) => t + l.amount, 0));
  const to = s.period.to;
  return {
    periodEnding: `${to.slice(5, 7)}/${to.slice(8, 10)}/${to.slice(0, 4)}`,
    paidHours: r2(s.regularHoursTotal),
    premiumHours: r2((s.overtimeHours ?? 0) + (s.seventhHours ?? 0)),
    comp, ded, totalComp, totalDed,
    net: r2(totalComp - totalDed),
  };
}
