import { L } from '@/i18n/L';
// Simple Hijri date converter using Intl API
export function toHijri(date: Date): { day: number; month: number; year: number } {
  const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });

  const parts = formatter.formatToParts(date);
  
  const day = parseInt(parts.find(p => p.type === 'day')?.value || '1', 10);
  const month = parseInt(parts.find(p => p.type === 'month')?.value || '1', 10);
  const year = parseInt(parts.find(p => p.type === 'year')?.value || '1446', 10);

  return { day, month, year };
}

export function getHijriDay(date: Date): number {
  return toHijri(date).day;
}

const HIJRI_MONTHS = [
  L("محرم"),
  L("صفر"),
  L("ربيع الأول"),
  L("ربيع الثاني"),
  L("جمادى الأولى"),
  L("جمادى الآخرة"),
  L("رجب"),
  L("شعبان"),
  L("رمضان"),
  L("شوال"),
  L("ذو القعدة"),
  L("ذو الحجة"),
];

export function getHijriMonthName(date: Date): string {
  const { month, year } = toHijri(date);
  return `${HIJRI_MONTHS[month - 1]} ${year}`;
}

export function getHijriFullDate(date: Date): string {
  const { day, month, year } = toHijri(date);
  return L("{0} {1} {2}هـ", day, HIJRI_MONTHS[month - 1], year);
}
