import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type StudentProfile = { name: string | null; email: string | null; phone: string | null };
export const EMPTY_PROFILE: StudentProfile = { name: null, email: null, phone: null };
const KEY = 'campus_notice_copilot.student_profile';

function ensureSecureStorage() {
  if (Platform.OS === 'web') throw new Error('Secure device storage is unavailable in a web browser.');
}
export function normalizeProfile(profile: StudentProfile): StudentProfile {
  return { name: profile.name?.trim() || null, email: profile.email?.trim() || null, phone: profile.phone?.trim() || null };
}
export async function loadProfile(): Promise<StudentProfile> {
  ensureSecureStorage();
  const raw = await SecureStore.getItemAsync(KEY);
  if (raw === null) return { ...EMPTY_PROFILE };
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid profile data');
  const data = parsed as Record<string, unknown>;
  if (['name', 'email', 'phone'].some(key => data[key] !== null && typeof data[key] !== 'string')) throw new Error('Invalid profile data');
  return normalizeProfile({ name: data.name as string | null, email: data.email as string | null, phone: data.phone as string | null });
}
export async function saveProfile(profile: StudentProfile): Promise<StudentProfile> {
  ensureSecureStorage();
  const normalized = normalizeProfile(profile);
  await SecureStore.setItemAsync(KEY, JSON.stringify(normalized));
  return normalized;
}
export async function clearProfile(): Promise<void> {
  ensureSecureStorage();
  await SecureStore.deleteItemAsync(KEY);
}
