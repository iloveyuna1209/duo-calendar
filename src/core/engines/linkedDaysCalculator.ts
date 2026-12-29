/**
 * Pure linked-days counter: increments automatically every calendar day
 * while the room is paired, with zero broken-streak penalties.
 */
export const LINKED_MILESTONES: readonly number[] = [7, 30, 100, 365];

const MS_PER_DAY = 86_400_000;

export function computeLinkedDays(linkedSince: Date | null | undefined, today: Date): number {
  if (!linkedSince) return 0;
  const startMs = Date.UTC(
    linkedSince.getFullYear(),
    linkedSince.getMonth(),
    linkedSince.getDate(),
  );
  const currentMs = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.floor((currentMs - startMs) / MS_PER_DAY);
  return diff < 0 ? 0 : diff + 1;
}

export function activeMilestone(linkedDays: number): number | null {
  if (linkedDays <= 0) return null;
  if (LINKED_MILESTONES.includes(linkedDays)) return linkedDays;
  if (linkedDays > 365 && linkedDays % 365 === 0) return 365;
  return null;
}

export function nextMilestone(linkedDays: number): number {
  for (const m of LINKED_MILESTONES) {
    if (linkedDays < m) return m;
  }
  return (Math.floor(linkedDays / 365) + 1) * 365;
}
