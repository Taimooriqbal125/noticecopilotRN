import { Platform } from 'react-native';
import { getDatabase } from '@/database/client';
import type { Entry, Timetable } from './model';

async function database() {
  const db = await getDatabase();
  await db.execAsync(`CREATE TABLE IF NOT EXISTS timetables (id TEXT PRIMARY KEY NOT NULL, section TEXT NOT NULL, offset_minutes INTEGER NOT NULL, active INTEGER NOT NULL, reminder_state TEXT NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_timetable ON timetables(active) WHERE active = 1;
    CREATE TABLE IF NOT EXISTS timetable_classes (id TEXT PRIMARY KEY NOT NULL, timetable_id TEXT NOT NULL, subject TEXT NOT NULL, weekday TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, class_date TEXT NOT NULL, room TEXT NOT NULL, section TEXT NOT NULL, FOREIGN KEY(timetable_id) REFERENCES timetables(id) ON DELETE CASCADE);`);
  return db;
}
type Row = { id: string; section: string; offset_minutes: number; active: number; reminder_state: Timetable['reminderState']; revision: number; created_at: string };
type ClassRow = { id: string; subject: string; weekday: string; start_time: string; end_time: string; class_date: string; room: string; section: string };
async function transaction(db: Awaited<ReturnType<typeof database>>, task: (db: Awaited<ReturnType<typeof database>>) => Promise<void>) {
  if (Platform.OS === 'web') await db.withTransactionAsync(() => task(db));
  else await db.withExclusiveTransactionAsync(async tx => task(tx as typeof db));
}
export async function listTimetables(): Promise<Timetable[]> {
  const db = await database();
  const rows = await db.getAllAsync<Row>('SELECT * FROM timetables ORDER BY created_at DESC');
  return Promise.all(rows.map(async r => ({ id: r.id, section: r.section, offset: r.offset_minutes, active: !!r.active, reminderState: r.reminder_state, revision: r.revision, createdAt: r.created_at, entries: (await db.getAllAsync<ClassRow>('SELECT * FROM timetable_classes WHERE timetable_id = ? ORDER BY rowid', r.id)).map(e => ({ id: e.id, subject: e.subject, weekday: e.weekday, startTime: e.start_time, endTime: e.end_time, date: e.class_date, room: e.room, section: e.section, reviewIssues: [], include: true })) })));
}
export async function saveTimetable(t: Timetable): Promise<void> {
  const db = await database();
  await transaction(db, async tx => {
    const existing = await tx.getFirstAsync<{ id: string }>('SELECT id FROM timetables WHERE id = ?', t.id);
    if (existing) return;
    const active = await tx.getFirstAsync<{ id: string }>('SELECT id FROM timetables WHERE active = 1');
    if (active) throw new Error('Disable your current timetable in Saved > Timetables to upload another.');
    await tx.runAsync('INSERT INTO timetables (id, section, offset_minutes, active, reminder_state, revision, created_at) VALUES (?, ?, ?, 1, ?, 1, ?)', t.id, t.section, t.offset, 'pending', t.createdAt);
    for (const e of t.entries) await insertEntry(tx, t.id, e);
  });
}
async function insertEntry(db: Awaited<ReturnType<typeof database>>, timetableId: string, e: Entry) {
  await db.runAsync('INSERT INTO timetable_classes (id, timetable_id, subject, weekday, start_time, end_time, class_date, room, section) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', e.id, timetableId, e.subject.trim(), e.weekday.trim().toLowerCase(), e.startTime.trim(), e.endTime.trim(), e.date.trim(), e.room.trim(), e.section.trim());
}
export async function updateTimetable(t: Timetable): Promise<void> {
  const db = await database();
  await transaction(db, async tx => {
    await tx.runAsync("UPDATE timetables SET offset_minutes = ?, revision = revision + 1, reminder_state = 'pending' WHERE id = ?", t.offset, t.id);
    await tx.runAsync('DELETE FROM timetable_classes WHERE timetable_id = ?', t.id);
    for (const e of t.entries) await insertEntry(tx, t.id, e);
  });
}
export async function setActive(id: string, active: boolean) {
  const db = await database();
  await transaction(db, async tx => {
    if (active) {
      const existing = await tx.getFirstAsync<{ id: string }>('SELECT id FROM timetables WHERE active = 1 AND id != ?', id);
      if (existing) throw new Error('Disable the active timetable before activating another.');
    }
    await tx.runAsync("UPDATE timetables SET active = ?, revision = revision + 1, reminder_state = 'pending' WHERE id = ?", active ? 1 : 0, id);
  });
}
export async function setReminderState(id: string, revision: number, state: Timetable['reminderState']) {
  const db = await database();
  await db.runAsync('UPDATE timetables SET reminder_state = ? WHERE id = ? AND revision = ?', state, id, revision);
}
