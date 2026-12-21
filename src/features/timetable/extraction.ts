import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Platform } from 'react-native';
import { validateImage } from '@/features/notices/extraction';
import type { Draft } from './model';
const generic = 'Could not read this timetable. Please check the image and try again.';
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export function parseTimetable(value: unknown): Draft {
  if (!record(value) || value.success !== true || !record(value.data) || !Array.isArray(value.data.entries) || !Array.isArray(value.data.warnings)) throw new Error(generic);
  const entries = value.data.entries.map((item: unknown) => {
    if (!record(item)) throw new Error(generic);
    for (const key of ['subject', 'weekday', 'startTime', 'endTime', 'date', 'room', 'section']) if (item[key] != null && typeof item[key] !== 'string') throw new Error(generic);
    if (item.reviewIssues != null && !Array.isArray(item.reviewIssues)) throw new Error(generic);
    return { id: Crypto.randomUUID(), subject: (item.subject as string | null) ?? '', weekday: ((item.weekday as string | null) ?? '').toLowerCase(), startTime: (item.startTime as string | null) ?? '', endTime: (item.endTime as string | null) ?? '', date: (item.date as string | null) ?? '', room: (item.room as string | null) ?? '', section: (item.section as string | null) ?? '', reviewIssues: (item.reviewIssues as unknown[] | null) ?? [], include: true as boolean | null };
  });
  const sections = entries.some(e => e.section.trim());
  if (sections) entries.forEach(e => { if (!e.section.trim()) e.include = null; });
  return { entries, warnings: value.data.warnings };
}
export async function extractTimetable(image: ImagePickerAsset): Promise<Draft> {
  await validateImage(image);
  const base = (Constants.expoConfig?.extra?.API_BASE_URL as string | undefined)?.trim();
  let url: URL;
  try { url = new URL(base ?? ''); if (!['https:', 'http:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw new Error(); } catch { throw new Error('Set API_BASE_URL to the server origin and restart the app.'); }
  const form = new FormData(); const name = image.fileName ?? (image.mimeType === 'image/png' ? 'timetable.png' : 'timetable.jpg');
  if (Platform.OS === 'web') form.append('image', image.file!, name);
  else form.append('image', { uri: image.uri, name, type: image.mimeType } as unknown as Blob);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhr.open('POST', `${url.origin}/api/timetables/extract`); xhr.timeout = 90000;
    xhr.onerror = () => reject(new Error('Could not reach the server. Check your connection and try again.'));
    xhr.ontimeout = () => reject(new Error('The request took too long. Check your connection and try again.'));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        const m: Record<number, string> = { 413: 'This image is larger than 5 MiB. Choose a smaller image.', 415: 'Choose a JPEG or PNG image.', 422: 'No readable timetable was found. Choose a clearer image.', 429: 'Too many requests. Please wait a moment and try again.' };
        reject(new Error(m[xhr.status] ?? (xhr.status >= 500 ? 'Timetable extraction is temporarily unavailable. Please try again later.' : generic))); return;
      }
      try { resolve(parseTimetable(JSON.parse(xhr.responseText))); } catch { reject(new Error(generic)); }
    };
    xhr.send(form);
  });
}
const drafts = new Map<string, Draft>();
export function putDraft(id: string, draft: Draft) { drafts.set(id, draft); }
export function getDraft(id: string) { return drafts.get(id); }
export function removeDraft(id: string) { drafts.delete(id); }
