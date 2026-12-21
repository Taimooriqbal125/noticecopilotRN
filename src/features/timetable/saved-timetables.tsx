import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { AlarmControls } from '@/features/alarms/alarm-controls';
import { clearTimetableAlarm } from '@/features/alarms/native-alarm';
import { Button, EntryEditor, OffsetPicker, ui } from './components';
import { nextMeeting, type Entry, type Timetable, validateEntry, weekdays } from './model';
import { reconcileReminders } from './reminders';
import { listTimetables, setActive, updateTimetable } from './storage';

export function SavedTimetables({ onCountChange }: { onCountChange?: () => void }) {
  const [tables, setTables] = useState<Timetable[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const [editing, setEditing] = useState<Timetable | null>(null); const [submitted, setSubmitted] = useState(false);
  const load = useCallback(async () => { setLoading(true); setError(''); try { await reconcileReminders(); setTables(await listTimetables()); onCountChange?.(); } catch { setError('Could not load saved timetables. Please try again.'); } finally { setLoading(false); } }, [onCountChange]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const action = async (task: () => Promise<void>) => { if (actionLock.current) return; actionLock.current = true; setBusy(true); setError(''); try { await task(); await reconcileReminders(true); setTables(await listTimetables()); } catch (e) { setError(e instanceof Error && e.message.startsWith('Disable the active') ? e.message : 'Could not update the timetable. Please try again.'); } finally { actionLock.current = false; setBusy(false); } };
  const saveEdits = () => { if (!editing) return; setSubmitted(true); if (editing.entries.some(e => validateEntry(e).length)) return; void action(async () => { await clearTimetableAlarm(editing.id); await updateTimetable(editing); setEditing(null); setSubmitted(false); }); };
  if (loading) return <ActivityIndicator color="#52664E" />;
  return <View style={{ gap: 12 }}>{busy ? <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={ui.row}><ActivityIndicator color="#52664E" /><Text style={ui.body}>Updating timetable and reminders?</Text></View> : null}{error ? <><Text accessibilityLiveRegion="polite" style={ui.error}>{error}</Text><Button title="Retry" secondary disabled={busy} onPress={() => void load()} /></> : null}
    {!error && tables.length === 0 ? <><Text style={ui.header}>No saved timetables yet.</Text><Text style={ui.body}>Timetables you save will appear here.</Text></> : null}
    {tables.map(t => {
      const now = new Date(); const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const todays = t.entries.filter(e => e.date ? e.date === today : e.weekday === weekdays[now.getDay()]);
      const nextAlarm = t.entries.map(entry => { const meeting = nextMeeting(entry, now); if (!meeting) return null; const alarm = new Date(meeting.getTime() - t.offset * 60000); if (alarm <= now && !entry.date) alarm.setDate(alarm.getDate() + 7); return alarm > now ? { entry, date: alarm } : null; }).filter((x): x is { entry: Entry; date: Date } => x !== null).sort((a, b) => a.date.getTime() - b.date.getTime())[0];
      const next = t.entries.map(e => ({ entry: e, date: nextMeeting(e, now) })).filter((x): x is { entry: Entry; date: Date } => !!x.date).sort((a, b) => a.date.getTime() - b.date.getTime())[0];
      return <View style={ui.card} key={t.id}><Text style={ui.header}>{t.active ? 'Active timetable' : 'Saved timetable'}</Text><Text style={ui.body}>Section: {t.section || 'Not specified'} · Reminder: {t.offset} minutes before</Text><Text style={t.reminderState === 'scheduled' ? ui.body : ui.error}>Reminders: {t.reminderState === 'scheduled' ? 'scheduled' : t.reminderState === 'pending' ? 'pending — retry needed' : 'off'}</Text>
        {t.active ? <><Text style={ui.label}>Today’s classes</Text><Text style={ui.body}>{todays.length ? todays.map(e => `${e.startTime} ${e.subject}`).join('\n') : 'No classes today.'}</Text><Text style={ui.label}>Next upcoming meeting</Text><Text style={ui.body}>{next ? `${next.entry.subject} · ${next.date.toLocaleString()}` : 'No upcoming meetings.'}</Text></> : null}
        {t.active ? <><Text style={ui.body}>{nextAlarm ? `One-time alarm for ${nextAlarm.entry.subject}: ${nextAlarm.date.toLocaleString()}.` : "No upcoming class alarm time."} Set it again for a later class after it rings.</Text><AlarmControls date={nextAlarm?.date ?? null} title={nextAlarm?.entry.subject ?? "Class alarm"} source={`timetable:${t.id}`} /></> : null}
        <Text style={ui.label}>Classes</Text>{t.entries.map(e => <Text style={ui.body} key={e.id}>{e.subject} · {e.date ? `One-time ${e.date}` : `Weekly ${e.weekday}`} · {e.startTime}{e.endTime ? `–${e.endTime}` : ''}{e.room ? ` · ${e.room}` : ''}</Text>)}
        <Button title="Edit date, time & reminders" disabled={busy} secondary onPress={() => { setEditing({ ...t, entries: t.entries.map(e => ({ ...e })) }); setSubmitted(false); }} />
        <Button title={t.active ? 'Disable timetable' : 'Reactivate timetable'} disabled={busy} secondary onPress={() => void action(async () => { if (t.active) await clearTimetableAlarm(t.id); await setActive(t.id, !t.active); })} />
        {t.active && t.reminderState !== 'scheduled' ? <Button title="Enable / retry reminders" disabled={busy} onPress={() => void action(async () => {})} /> : null}
        {!t.active && t.reminderState === 'pending' ? <Button title="Retry reminder cancellation" disabled={busy} secondary onPress={() => void action(async () => {})} /> : null}
      </View>;
    })}
    {editing ? <View style={ui.warning}><Text style={ui.header}>Edit date, time & reminders</Text>{editing.entries.map(e => <EntryEditor key={e.id} disabled={busy} entry={e} scheduleOnly showErrors={submitted} onChange={next => setEditing({ ...editing, entries: editing.entries.map(x => x.id === next.id ? next : x) })} />)}<OffsetPicker disabled={busy} value={editing.offset} onChange={offset => setEditing({ ...editing, offset })} />{submitted && editing.entries.some(e => validateEntry(e).length) ? <Text style={ui.error}>Correct the class details before saving.</Text> : null}<Button title={busy ? 'Saving…' : 'Save changes'} disabled={busy} loading={busy} onPress={saveEdits} /><Button title="Cancel" secondary disabled={busy} onPress={() => setEditing(null)} /></View> : null}
  </View>;
}
