import { getDatabase } from '@/database/client';
import type { ExtractedNotice } from './extraction';

export type SavedNotice = { id: string; savedAt: string; extraction: ExtractedNotice };
async function database() {
  const db = await getDatabase();
  await db.execAsync('CREATE TABLE IF NOT EXISTS saved_notices (id TEXT PRIMARY KEY NOT NULL, saved_at TEXT NOT NULL, extraction TEXT NOT NULL)');
  return db;
}
export async function saveNotice(notice: SavedNotice) {
  const db = await database();
  await db.runAsync('INSERT INTO saved_notices (id, saved_at, extraction) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET extraction = excluded.extraction', notice.id, notice.savedAt, JSON.stringify(notice.extraction));
}
type Row = { id: string; saved_at: string; extraction: string };
function convert(row: Row): SavedNotice { return { id: row.id, savedAt: row.saved_at, extraction: JSON.parse(row.extraction) as ExtractedNotice }; }
export async function listSavedNotices(): Promise<SavedNotice[]> {
  const db = await database();
  return (await db.getAllAsync<Row>('SELECT id, saved_at, extraction FROM saved_notices ORDER BY saved_at DESC')).map(convert);
}
export async function getSavedNotice(id: string): Promise<SavedNotice | null> {
  const db = await database();
  const row = await db.getFirstAsync<Row>('SELECT id, saved_at, extraction FROM saved_notices WHERE id = ?', id);
  return row ? convert(row) : null;
}
