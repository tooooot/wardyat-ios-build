import { isEN } from '@/i18n/L';
import { ShiftType, ShiftGroup, ShiftConfig, ScheduleBlock, CustomSchedule, DEFAULT_CONFIG } from '@/types/shift';
import { differenceInDays, parseISO, format } from 'date-fns';

// Calculate the total cycle length
export function getCycleLength(config: ShiftConfig): number {
  const { pattern } = config;
  return (
    pattern.morningDays +
    pattern.morningOffDays +
    pattern.afternoonDays +
    pattern.afternoonOffDays +
    pattern.nightDays +
    pattern.nightOffDays
  );
}

// Get shift type for a specific day in the cycle (0-indexed)
// Order: Morning → Night → Afternoon (as per the schedule)
export function getShiftTypeForCycleDay(dayInCycle: number, config: ShiftConfig): ShiftType {
  const { pattern } = config;
  
  let cumulative = 0;
  
  // Morning shift (7 days)
  cumulative += pattern.morningDays;
  if (dayInCycle < cumulative) return 'morning';
  
  // Morning off (3 days)
  cumulative += pattern.morningOffDays;
  if (dayInCycle < cumulative) return 'off';
  
  // Night shift (7 days) - comes BEFORE afternoon
  cumulative += pattern.nightDays;
  if (dayInCycle < cumulative) return 'night';
  
  // Night off (2 days)
  cumulative += pattern.nightOffDays;
  if (dayInCycle < cumulative) return 'off';
  
  // Afternoon shift (7 days) - comes AFTER night
  cumulative += pattern.afternoonDays;
  if (dayInCycle < cumulative) return 'afternoon';
  
  // Afternoon off (2 days)
  return 'off';
}

// Calculate shift offset for each group based on the actual schedule
// Offsets calculated from January 8, 2026 reference date
export function getGroupOffset(group: ShiftGroup, cycleLength: number): number {
// Based on the 2026 schedule reference:
  // A: In Afternoon on Jan 1, starts Morning on Jan 8 (day 0)
  // B: In Morning Off on Jan 1 (day 7)
  // C: Starts Morning on Jan 1 (day 0 on Jan 1, so offset makes Jan 1 = cycle day 0)
  // D: In Night shift on Jan 1 (day 14)
  const offsets: Record<ShiftGroup, number> = {
    'A': 0,
    'B': 14,
    'C': 7,
    'D': 21,
  };
  return offsets[group];
}

// Get shift for a specific date and group
export function getShiftForDate(
  date: Date,
  group: ShiftGroup,
  config: ShiftConfig = DEFAULT_CONFIG
): ShiftType {
  const ov = config.overrides?.[format(date, 'yyyy-MM-dd')];
  if (ov) return ov.type;
  if (config.custom && config.custom.blocks.length > 0) {
    return getCustomShift(date, config.custom);
  }
  const startDate = parseISO(config.startDate);
  const daysDiff = differenceInDays(date, startDate);
  const cycleLength = getCycleLength(config);
  const groupOffset = getGroupOffset(group, cycleLength);
  
  // Calculate position in cycle, accounting for group offset
  let dayInCycle = (daysDiff + groupOffset) % cycleLength;
  if (dayInCycle < 0) dayInCycle += cycleLength;
  
  return getShiftTypeForCycleDay(dayInCycle, config);
}

// Get all shifts for a month
export function getMonthShifts(
  year: number,
  month: number,
  group: ShiftGroup,
  config: ShiftConfig = DEFAULT_CONFIG
): Map<string, ShiftType> {
  const shifts = new Map<string, ShiftType>();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month, day);
    const dateKey = format(date, 'yyyy-MM-dd');
    shifts.set(dateKey, getShiftForDate(date, group, config));
  }
  
  return shifts;
}

// Calculate days until salary
export function getDaysUntilSalary(salaryDay: number): number {
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  
  let salaryDate: Date;
  
  if (currentDay < salaryDay) {
    // Salary is this month
    salaryDate = new Date(currentYear, currentMonth, salaryDay);
  } else {
    // Salary is next month
    salaryDate = new Date(currentYear, currentMonth + 1, salaryDay);
  }
  
  return differenceInDays(salaryDate, today);
}

// Convert number to Arabic numerals
export function toArabicNumerals(num: number): string {
  if (isEN) return num.toString();
  const arabicNumerals = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return num.toString().split('').map(digit => arabicNumerals[parseInt(digit)] || digit).join('');
}


// ===== الجدول المخصص =====

export function customCycleLength(c: CustomSchedule): number {
  return c.blocks.reduce((n, b) => n + b.days, 0);
}

/** موضع التاريخ داخل الدورة المخصصة (0-based) */
export function customDayInCycle(date: Date, c: CustomSchedule): number {
  const len = customCycleLength(c);
  const diff = differenceInDays(date, parseISO(c.anchorDate));
  return (((diff + c.anchorIndex) % len) + len) % len;
}

function blockAt(blocks: ScheduleBlock[], index: number) {
  let start = 0;
  for (const b of blocks) {
    if (index < start + b.days) return { block: b, offset: index - start };
    start += b.days;
  }
  return { block: blocks[blocks.length - 1], offset: 0 };
}

export function getCustomShift(date: Date, c: CustomSchedule): ShiftType {
  return blockAt(c.blocks, customDayInCycle(date, c)).block.type;
}

/** كتل الجدول الافتراضي بالترتيب الفعلي (صباح، راحة، ليل، راحة، عصر، راحة) */
export function getStandardBlocks(config: ShiftConfig): ScheduleBlock[] {
  const p = config.pattern;
  return [
    { type: 'morning' as ShiftType, days: p.morningDays },
    { type: 'off' as ShiftType, days: p.morningOffDays },
    { type: 'night' as ShiftType, days: p.nightDays },
    { type: 'off' as ShiftType, days: p.nightOffDays },
    { type: 'afternoon' as ShiftType, days: p.afternoonDays },
    { type: 'off' as ShiftType, days: p.afternoonOffDays },
  ].filter((b) => b.days > 0);
}

export interface ShiftRun {
  type: ShiftType;
  /** رقم اليوم داخل الكتلة الحالية (يبدأ من 1) */
  dayNumber: number;
  /** طول الكتلة الحالية بالأيام */
  length: number;
  /** الأيام المتبقية بعد اليوم حتى نهاية الكتلة */
  remaining: number;
}

/** «أنا في اليوم كم من الشفت» — للويدجت والعرض، للجدول الافتراضي والمخصص */
export function getShiftRun(date: Date, group: ShiftGroup, config: ShiftConfig = DEFAULT_CONFIG): ShiftRun {
  let blocks: ScheduleBlock[];
  let index: number;
  if (config.custom && config.custom.blocks.length > 0) {
    blocks = config.custom.blocks;
    index = customDayInCycle(date, config.custom);
  } else {
    blocks = getStandardBlocks(config);
    const len = getCycleLength(config);
    const diff = differenceInDays(date, parseISO(config.startDate));
    index = (((diff + getGroupOffset(group, len)) % len) + len) % len;
  }
  const ov = config.overrides?.[format(date, 'yyyy-MM-dd')];
  if (ov) return { type: ov.type, dayNumber: 1, length: 1, remaining: 0 };
  const { block, offset } = blockAt(blocks, index);
  return { type: block.type, dayNumber: offset + 1, length: block.days, remaining: block.days - offset - 1 };
}
