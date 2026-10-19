export const SHIFT_GROUPS = ["A", "B", "C", "D"] as const;
export type ShiftGroup = (typeof SHIFT_GROUPS)[number];
