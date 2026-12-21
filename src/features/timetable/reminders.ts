import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { listTimetables, setReminderState } from './storage';
import { parseDate, weekdays } from './model';

let pendingRun: Promise<void> | null = null;
export function reconcileReminders(requestPermission = false): Promise<void> {
  const previous = pendingRun;
  const run = (async () => { if (previous) await previous.catch(() => {}); await reconcile(requestPermission); })();
  pendingRun = run;
  void run.finally(() => { if (pendingRun === run) pendingRun = null; }).catch(() => {});
  return run;
}
async function reconcile(requestPermission: boolean) {
  const tables = await listTimetables();
  const targets = tables.filter(t => t.reminderState === 'pending' || (requestPermission && t.active));
  if (!targets.length) return;
  if (Platform.OS === 'web') { for (const t of targets) await setReminderState(t.id, t.revision, 'off'); return; }
  for (const t of targets) {
    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const notification of scheduled) if (notification.content.data?.timetableId === t.id) await Notifications.cancelScheduledNotificationAsync(notification.identifier);
      if (!t.active) { await setReminderState(t.id, t.revision, 'off'); continue; }
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('timetable-reminders', { name: 'Timetable reminders', importance: 3 });
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && requestPermission) permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted) { await setReminderState(t.id, t.revision, 'off'); continue; }
      let scheduledCount = 0;
      for (const entry of t.entries) {
        const [hour, minute] = entry.startTime.split(':').map(Number);
        let trigger: Notifications.NotificationTriggerInput;
        if (entry.date) {
          const date = parseDate(entry.date)!; date.setHours(hour, minute - t.offset, 0, 0);
          if (date.getTime() <= Date.now()) continue;
          trigger = { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'timetable-reminders' };
        } else {
          const initialDay = weekdays.indexOf(entry.weekday as typeof weekdays[number]);
          const minutes = hour * 60 + minute - t.offset;
          const shifted = (minutes + 1440) % 1440;
          const weekday = ((initialDay + (minutes < 0 ? 6 : 0)) % 7) + 1;
          trigger = { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour: Math.floor(shifted / 60), minute: shifted % 60, channelId: 'timetable-reminders' };
        }
        await Notifications.scheduleNotificationAsync({ identifier: `timetable:${t.id}:${t.revision}:${entry.id}`, content: { title: entry.subject, body: `Class starts in ${t.offset} minutes${entry.room ? ` · ${entry.room}` : ''}.`, data: { timetableId: t.id } }, trigger });
        scheduledCount += 1;
      }
      await setReminderState(t.id, t.revision, scheduledCount ? 'scheduled' : 'off');
    } catch { await setReminderState(t.id, t.revision, 'pending'); }
  }
}
