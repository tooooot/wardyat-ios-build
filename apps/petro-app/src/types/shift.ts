import { L } from '@/i18n/L';
export type ShiftType = 'morning' | 'afternoon' | 'night' | 'off';
export type ShiftGroup = 'A' | 'B' | 'C' | 'D';

export interface ShiftPattern {
  morningDays: number;
  morningOffDays: number;
  afternoonDays: number;
  afternoonOffDays: number;
  nightDays: number;
  nightOffDays: number;
}

/** كتلة في الدورة المخصصة: نوع الوردية × عدد الأيام المتتالية */
export interface ScheduleBlock {
  type: ShiftType;
  days: number;
}

/** جدول مخصص اختياري يحلّ محل النمط الافتراضي لهذا المستخدم فقط */
export interface CustomSchedule {
  blocks: ScheduleBlock[];
  /** تاريخ مرجعي (yyyy-MM-dd) ورقم اليوم فيه ضمن الدورة (0-based) */
  anchorDate: string;
  anchorIndex: number;
}

/** تعديل وردية يوم بعينه (تبديل/تغطية): النوع وعدد الساعات 8 أو 12 */
export interface ShiftOverride {
  type: ShiftType;
  hours: 8 | 12;
}

export interface ShiftConfig {
  pattern: ShiftPattern;
  salaryDay: number;
  startDate: string; // Reference start date for shift calculation
  /** غيابه = الجدول الافتراضي كما هو (المجموعات A–D) */
  custom?: CustomSchedule | null;
  /** تعديلات أيام مفردة بمفتاح yyyy-MM-dd؛ غيابها = الجدول كما هو */
  overrides?: Record<string, ShiftOverride>;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  type: 'holiday' | 'occasion' | 'vacation' | 'salary' | 'school' | 'religious' | 'national' | 'citizen_account';
  /** نهاية فترة متعددة الأيام (اختياري) */
  endDate?: string;
  description?: string;
}

export interface VacationSuggestion {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  type: 'school' | 'eid' | 'ramadan' | 'national' | 'custom';
}

export const SHIFT_LABELS: Record<ShiftType, string> = {
  morning: L("دوام صبح"),
  afternoon: L("دوام العصر"),
  night: L("دوام ليل"),
  off: L("راحة"),
};

export const DEFAULT_PATTERN: ShiftPattern = {
  morningDays: 7,
  morningOffDays: 3,
  afternoonDays: 7,
  afternoonOffDays: 2,
  nightDays: 7,
  nightOffDays: 2,
};

export const DEFAULT_CONFIG: ShiftConfig = {
  pattern: DEFAULT_PATTERN,
  salaryDay: 27,
  startDate: '2026-01-08',
};
