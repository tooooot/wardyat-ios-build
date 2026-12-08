import { L } from '@/i18n/L';
/** تصدير واستعادة سجل العمل الإضافي — منطق نقي (الملف يبقى عند المستخدم، لا رفع لأي سحابة) */
import { WorkLog, WorkLogMap, DETAIL_KEYS } from '@/utils/workLogs';

export const BACKUP_FORMAT = 'petro-work-logs';
export const BACKUP_VERSION = 1;

export interface BackupFile { format: string; version: number; exportedAt: string; count: number; logs: WorkLogMap }

export function buildBackup(logs: WorkLogMap, now: Date = new Date()): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), count: Object.keys(logs).length, logs };
}

const CSV_COLS: { h: string; get: (l: WorkLog) => string | number }[] = [
  { h: L("التاريخ"), get: (l) => l.date },
  { h: L("ساعات العمل الإضافي"), get: (l) => l.overtimeHours },
  { h: L("ساعات ناقصة"), get: (l) => l.shortHours ?? '' },
  { h: L("نوع اليوم"), get: (l) => l.kindId ?? '' },
  { h: L("الوردية"), get: (l) => l.shift ?? '' },
  { h: L("وقت الدخول"), get: (l) => l.inTime ?? '' },
  { h: L("وقت الخروج"), get: (l) => l.outTime ?? '' },
  { h: L("المعتمِد"), get: (l) => l.approver ?? '' },
  { h: L("السبب"), get: (l) => l.reason ?? '' },
  { h: L("سُجّل في"), get: (l) => l.recordedAt ?? '' },
  { h: L("آخر تعديل"), get: (l) => l.updatedAt ?? '' },
];

function cell(v: string | number): string {
  const t = String(v);
  // حماية Excel من الصيغ المحقونة
  const safe = /^[=+\-@]/.test(t) && Number.isNaN(Number(t)) ? `'${t}` : t;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV بترتيب التاريخ مع BOM ليفتحه Excel بالعربية صحيحاً */
export function toCsv(logs: WorkLogMap): string {
  const rows = Object.values(logs).sort((a, b) => a.date.localeCompare(b.date));
  const lines = [CSV_COLS.map((c) => c.h).join(',')];
  for (const r of rows) lines.push(CSV_COLS.map((c) => cell(c.get(r))).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanLog(key: string, raw: unknown): WorkLog | null {
  if (!raw || typeof raw !== 'object' || !DATE_RE.test(key)) return null;
  const r = raw as Record<string, unknown>;
  const oh = Number(r.overtimeHours);
  if (!Number.isFinite(oh) || oh < 0 || oh > 24) return null;
  const log: WorkLog = { date: key, overtimeHours: oh };
  const sh = Number(r.shortHours);
  if (r.shortHours != null && Number.isFinite(sh) && sh > 0 && sh <= 24) log.shortHours = sh;
  for (const k of ['kindId', 'recordedAt', 'updatedAt', ...DETAIL_KEYS] as const) {
    const v = r[k];
    if (typeof v === 'string' && v.trim()) log[k] = v.slice(0, 200);
  }
  return log;
}

export type ParseResult = { ok: true; logs: WorkLogMap; skipped: number } | { ok: false; error: string };

/** يقرأ ملف نسخة احتياطية؛ يتجاهل السجلات التالفة ويعدّها */
export function parseBackup(text: string): ParseResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, error: L("الملف ليس نسخة احتياطية صالحة") }; }
  const d = data as Partial<BackupFile> | null;
  if (!d || d.format !== BACKUP_FORMAT || !d.logs || typeof d.logs !== 'object') return { ok: false, error: L("الملف ليس من تطبيق ورديات بترو") };
  if (typeof d.version === 'number' && d.version > BACKUP_VERSION) return { ok: false, error: L("نسخة الملف أحدث من التطبيق، حدّث التطبيق أولاً") };
  const logs: WorkLogMap = {};
  let skipped = 0;
  for (const [k, v] of Object.entries(d.logs)) {
    const c = cleanLog(k, v);
    if (c) logs[k] = c; else skipped += 1;
  }
  return { ok: true, logs, skipped };
}

/** دمج الاستعادة: لا يمسح شيئاً؛ عند التعارض يغلب الأحدث تعديلاً (وعند انعدام الختم يغلب الموجود) */
export function mergeRestore(current: WorkLogMap, incoming: WorkLogMap): { merged: WorkLogMap; added: number; updated: number } {
  const merged = { ...current };
  let added = 0, updated = 0;
  for (const [k, inc] of Object.entries(incoming)) {
    const cur = current[k];
    if (!cur) { merged[k] = inc; added += 1; continue; }
    if ((inc.updatedAt ?? '') > (cur.updatedAt ?? '')) { merged[k] = { ...inc, recordedAt: cur.recordedAt ?? inc.recordedAt }; updated += 1; }
  }
  return { merged, added, updated };
}
