export const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
export type Entry = { id: string; subject: string; weekday: string; startTime: string; endTime: string; date: string; room: string; section: string; reviewIssues: unknown[]; include: boolean | null };
export type Draft = { entries: Entry[]; warnings: unknown[] };
export type Timetable = { id: string; section: string; offset: number; active: boolean; reminderState: 'pending' | 'off' | 'scheduled'; revision: number; createdAt: string; entries: Entry[] };
export function validTime(t: string) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }
export function parseDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return d.getFullYear() === Number(match[1]) && d.getMonth() === Number(match[2]) - 1 && d.getDate() === Number(match[3]) ? d : null;
}
export function validateEntry(e: Entry): string[] {
  const result: string[] = [];
  if (!e.subject.trim()) result.push('Enter a subject.');
  if (!validTime(e.startTime)) result.push('Enter a start time as HH:mm (24-hour).');
  if (e.endTime && !validTime(e.endTime)) result.push('Enter an end time as HH:mm (24-hour), or leave it blank.');
  const day = e.weekday.trim().toLowerCase();
  if (day && !weekdays.includes(day as typeof weekdays[number])) result.push('Choose a valid weekday.');
  if (e.date.trim()) {
    const date = parseDate(e.date.trim());
    if (!date) result.push('Enter a valid date as YYYY-MM-DD.');
    else if (day && weekdays.includes(day as typeof weekdays[number]) && weekdays[date.getDay()] !== day) result.push('The weekday must match the date.');
  } else if (!weekdays.includes(day as typeof weekdays[number])) result.push('Choose a weekday for a weekly class.');
  return result;
}
export function validateDraft(entries: Entry[], section: string): string[] {
  const sections = [...new Set(entries.map(e => e.section.trim()).filter(Boolean))];
  const errors: string[] = [];
  if (sections.length > 1 && !section) errors.push('Select a section before saving.');
  if (sections.length && entries.some(e => !e.section.trim() && e.include === null)) errors.push('Choose Include or Exclude for every unlabelled class.');
  const included = entries.filter(e => e.include === true && (!e.section.trim() || !section || e.section.trim() === section));
  if (!included.length) errors.push('Include at least one class.');
  if (included.some(e => validateEntry(e).length)) errors.push('Correct the highlighted class details.');
  return errors;
}
export function displayIssue(value: unknown): string { return typeof value === 'string' ? value : JSON.stringify(value) ?? 'Review this detail.'; }
export function nextMeeting(entry: Entry, now = new Date()): Date | null {
  if (!validTime(entry.startTime)) return null;
  const [hour, minute] = entry.startTime.split(':').map(Number);
  const date = entry.date ? parseDate(entry.date) : new Date(now);
  if (!date) return null;
  date.setHours(hour, minute, 0, 0);
  if (!entry.date) {
    const weekday = weekdays.indexOf(entry.weekday.toLowerCase() as typeof weekdays[number]);
    if (weekday < 0) return null;
    date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7));
    if (date <= now) date.setDate(date.getDate() + 7);
  }
  return date > now ? date : null;
}
