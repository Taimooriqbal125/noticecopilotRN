import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

type AlarmStatus = { exactAllowed: boolean; notificationsEnabled: boolean; pending: boolean; ringing: boolean; time: number; source: string };
type AlarmModule = { status(): Promise<AlarmStatus>; schedule(time: number, title: string, source: string): Promise<void>; cancel(): Promise<void>; stop(): Promise<void>; openExactAlarmSettings(): Promise<void> };
const native = Platform.OS === 'android' ? requireOptionalNativeModule<AlarmModule>('CampusAlarm') : null;
export const alarmAvailable = native !== null;
export async function alarmStatus() { if (!native) throw new Error('Audible alarms require an Android development build.'); return native.status(); }
export async function setAudibleAlarm(time: Date, title: string, source: string) {
  if (!native) throw new Error('Audible alarms require an Android development build.');
  if (!(time.getTime() > Date.now())) throw new Error('Choose a future alarm time.');
  const current = await native.status();
  if (current.pending || current.ringing) throw new Error('An audible alarm is already set or ringing. Cancel or stop it first.');
  if (!current.exactAllowed) throw new Error('Allow exact alarms in Android settings, then try again.');
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Allow notifications in Android settings so you can stop the alarm.');
  if (!(await native.status()).notificationsEnabled) throw new Error('Enable app notifications and the Audible alarms channel in Android settings.');
  try { await native.schedule(time.getTime(), title, source); }
  catch { throw new Error('Could not set the audible alarm. Check alarm and notification access, then try again.'); }
}
export async function cancelAudibleAlarm() { if (!native) throw new Error('Audible alarms are unavailable.'); await native.cancel(); }
export async function stopAudibleAlarm() { if (!native) throw new Error('Audible alarms are unavailable.'); await native.stop(); }
export async function openAlarmSettings() { if (!native) throw new Error('Audible alarms are unavailable.'); await native.openExactAlarmSettings(); }
export async function clearTimetableAlarm(id: string) {
  if (!native) return;
  const current = await native.status();
  if (current.source !== `timetable:${id}`) return;
  if (current.ringing) await native.stop();
  if (current.pending) await native.cancel();
}
