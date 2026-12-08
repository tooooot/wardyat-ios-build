import { L } from '@/i18n/L';
/**
 * Single source of truth for event-type colors. Used by:
 *   - CalendarDay (bottom strips)
 *   - DayDetailSheet (event cards)
 *   - CountdownsPage (list rows)
 *   - EventColorBar (legend)
 *   - HolidaysLegendBar (filters)
 *
 * Every event sub-type gets its own DISTINCT color so users can decode the
 * calendar at a glance even when multiple events overlap on the same day.
 */
import { CalendarEvent } from '@/types/shift';
import {
  Wallet, Star, CalendarHeart, GraduationCap, Users, Plane,
  Sparkles, Building2, Moon,
} from 'lucide-react';

export type EventKind =
  | 'salary'
  | 'national_day'      // اليوم الوطني
  | 'founding_day'      // يوم التأسيس
  | 'eid_fitr'          // عيد الفطر
  | 'eid_adha'          // عيد الأضحى
  | 'ramadan'           // رمضان
  | 'school'            // مدارس عام
  | 'school_eid'        // إجازة مدارس حول العيد (مميّز)
  | 'citizen_account'   // حساب المواطن
  | 'vacation'          // إجازة شخصية
  | 'personal'          // فعالية شخصية
  | 'other';

export const COLOR_META: Record<EventKind, {
  // Bottom strip (vivid solid) — visible on tiny day cells
  strip: string;
  // Card background
  bg: string;
  // Card border
  border: string;
  // Card text
  text: string;
  // Hex for CSS gradients (calendar mini-strips)
  hex: string;
  // Lucide icon
  Icon: any;
  // Display label (Arabic — fallback when i18n key missing)
  arLabel: string;
  enLabel: string;
}> = {
  salary:          { strip: 'bg-emerald-500',   bg: 'bg-emerald-500/10',  border: 'border-emerald-500/30',  text: 'text-emerald-700 dark:text-emerald-300',   hex: '#10b981', Icon: Wallet,         arLabel: L("راتب"),              enLabel: 'Salary' },
  national_day:    { strip: 'bg-green-600',     bg: 'bg-green-500/10',    border: 'border-green-500/30',    text: 'text-green-700 dark:text-green-300',       hex: '#16a34a', Icon: Star,           arLabel: L("اليوم الوطني"),     enLabel: 'National Day' },
  founding_day:    { strip: 'bg-emerald-700',   bg: 'bg-emerald-600/10',  border: 'border-emerald-600/30',  text: 'text-emerald-800 dark:text-emerald-200',   hex: '#047857', Icon: Building2,      arLabel: L("يوم التأسيس"),      enLabel: 'Founding Day' },
  eid_fitr:        { strip: 'bg-pink-500',      bg: 'bg-pink-500/10',     border: 'border-pink-500/30',     text: 'text-pink-700 dark:text-pink-300',         hex: '#ec4899', Icon: Sparkles,       arLabel: L("عيد الفطر"),         enLabel: 'Eid Al-Fitr' },
  eid_adha:        { strip: 'bg-rose-500',      bg: 'bg-rose-500/10',     border: 'border-rose-500/30',     text: 'text-rose-700 dark:text-rose-300',         hex: '#f43f5e', Icon: Sparkles,       arLabel: L("عيد الأضحى"),       enLabel: 'Eid Al-Adha' },
  ramadan:         { strip: 'bg-purple-500',    bg: 'bg-purple-500/10',   border: 'border-purple-500/30',   text: 'text-purple-700 dark:text-purple-300',     hex: '#a855f7', Icon: Moon,           arLabel: L("رمضان"),             enLabel: 'Ramadan' },
  school:          { strip: 'bg-blue-500',      bg: 'bg-blue-500/10',     border: 'border-blue-500/30',     text: 'text-blue-700 dark:text-blue-300',         hex: '#3b82f6', Icon: GraduationCap,  arLabel: L("إجازة مدارس"),      enLabel: 'School holiday' },
  school_eid:      { strip: 'bg-orange-500',    bg: 'bg-orange-500/10',   border: 'border-orange-500/30',   text: 'text-orange-700 dark:text-orange-300',     hex: '#f97316', Icon: GraduationCap,  arLabel: L("إجازة مدارس (عيد)"),enLabel: 'School Eid break' },
  citizen_account: { strip: 'bg-cyan-500',      bg: 'bg-cyan-500/10',     border: 'border-cyan-500/30',     text: 'text-cyan-700 dark:text-cyan-300',         hex: '#06b6d4', Icon: Users,          arLabel: L("حساب المواطن"),     enLabel: 'Citizen Account' },
  vacation:        { strip: 'bg-red-500',       bg: 'bg-red-500/10',      border: 'border-red-500/30',      text: 'text-red-700 dark:text-red-300',           hex: '#ef4444', Icon: Plane,          arLabel: L("إجازة"),             enLabel: 'Leave' },
  personal:        { strip: 'bg-amber-500',     bg: 'bg-amber-500/10',    border: 'border-amber-500/30',    text: 'text-amber-700 dark:text-amber-300',       hex: '#f59e0b', Icon: Star,           arLabel: L("شخصية"),             enLabel: 'Personal' },
  other:           { strip: 'bg-slate-400',     bg: 'bg-slate-500/10',    border: 'border-slate-500/30',    text: 'text-slate-700 dark:text-slate-300',       hex: '#64748b', Icon: Star,           arLabel: L("حدث"),                enLabel: 'Event' },
};

/** Map a raw CalendarEvent to a specific EventKind based on type + title. */
export function classifyEvent(ev: CalendarEvent): EventKind {
  const title = ev.title || '';
  if (ev.type === 'salary') return 'salary';
  if (ev.type === 'citizen_account' || title.includes('حساب المواطن')) return 'citizen_account';
  if (title.includes('عيد الفطر') && (ev.type === 'school' || title.includes('مدارس'))) return 'school_eid';
  if (title.includes('عيد الأضحى') && (ev.type === 'school' || title.includes('مدارس'))) return 'school_eid';
  if (title.includes('عيد الفطر')) return 'eid_fitr';
  if (title.includes('عيد الأضحى')) return 'eid_adha';
  if (title.includes('رمضان')) return 'ramadan';
  if (title.includes('اليوم الوطني')) return 'national_day';
  if (title.includes('التأسيس')) return 'founding_day';
  if (ev.type === 'school' || title.includes('فصل') || title.includes('منتصف') || title.includes('الصيفية')) return 'school';
  if (ev.type === 'vacation') return 'vacation';
  if (ev.type === 'religious') return 'eid_fitr'; // generic religious fallback
  if (ev.type === 'national' || ev.type === 'holiday') return 'national_day';
  return 'personal';
}

export function eventMeta(ev: CalendarEvent) {
  return COLOR_META[classifyEvent(ev)];
}

/** Returns up to 4 distinct EventKinds present in a list of events for the day. */
export function distinctKinds(events: CalendarEvent[]): EventKind[] {
  const seen = new Set<EventKind>();
  for (const ev of events) {
    seen.add(classifyEvent(ev));
    if (seen.size >= 4) break;
  }
  return [...seen];
}
