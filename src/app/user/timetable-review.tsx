import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Choice, EntryEditor, OffsetPicker, ui } from '@/features/timetable/components';
import { getDraft, removeDraft } from '@/features/timetable/extraction';
import { displayIssue, type Entry, validateDraft } from '@/features/timetable/model';
import { reconcileReminders } from '@/features/timetable/reminders';
import { listTimetables, saveTimetable } from '@/features/timetable/storage';

export default function TimetableReview() {
  const { draft: key } = useLocalSearchParams<{ draft: string }>();
  const initial = getDraft(key);
  const [entries, setEntries] = useState<Entry[]>(initial?.entries ?? []);
  const sections = [...new Set(entries.map(e => e.section.trim()).filter(Boolean))];
  const [section, setSection] = useState(sections.length === 1 ? sections[0] : '');
  const [offset, setOffset] = useState(30); const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [done, setDone] = useState(false); const [reminderState, setReminderState] = useState('pending');
  const lock = useRef(false); const createdAt = useRef(new Date().toISOString());
  useEffect(() => () => removeDraft(key), [key]);
  if (!initial) return <SafeAreaView style={ui.safe}><View style={ui.content}><Text style={ui.error}>This draft is no longer available. Upload the image again.</Text><Button title="Go back" onPress={() => router.back()} /></View></SafeAreaView>;
  const change = (entry: Entry) => setEntries(old => old.map(e => e.id === entry.id ? entry : e));
  const save = async () => {
    if (lock.current) return;
    setSubmitted(true); const errors = validateDraft(entries, section); if (errors.length) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const included = entries.filter(e => e.include === true && (!e.section.trim() || !section || e.section.trim() === section));
      await saveTimetable({ id: key, section, offset, active: true, reminderState: 'pending', revision: 1, createdAt: createdAt.current, entries: included });
      await reconcileReminders(true);
      const timetable = (await listTimetables()).find(t => t.id === key);
      setReminderState(timetable?.reminderState ?? 'pending'); setDone(true);
    } catch (e) { setError(e instanceof Error && e.message.startsWith('Disable your current') ? e.message : 'Could not save the timetable. Your draft is still here; try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  if (done) return <SafeAreaView style={ui.safe}><View style={ui.content}><Text style={ui.title}>Timetable saved</Text><Text style={ui.body}>Your timetable is active.</Text><Text style={reminderState === 'scheduled' ? ui.body : ui.error}>{reminderState === 'scheduled' ? 'Class reminders are scheduled.' : reminderState === 'off' ? 'Reminders are off. Enable them in Saved > Timetables.' : 'Reminders are pending. Retry in Saved > Timetables.'}</Text><Button title="View saved timetables" onPress={() => router.replace({ pathname: '/user/saved', params: { tab: 'timetables' } } as unknown as Href)} /></View></SafeAreaView>;
  return <SafeAreaView style={ui.safe}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={ui.content}>
    <Button title="Back" secondary disabled={busy} onPress={() => router.back()} /><Text accessibilityRole="header" style={ui.title}>Review timetable</Text><Text style={ui.error}>Draft only - not saved or activated.</Text>
    {initial.warnings.length ? <View style={ui.warning}><Text style={ui.label}>Extraction warnings</Text>{initial.warnings.map((w, i) => <Text key={i} style={ui.body}>{displayIssue(w)}</Text>)}</View> : null}
    {sections.length ? <View><Text style={ui.label}>Section {sections.length > 1 ? '(select one)' : ''}</Text><View style={ui.row}>{sections.map(s => <Choice key={s} title={s} selected={s === section} disabled={busy} onPress={() => setSection(s)} />)}</View></View> : null}
    {entries.map((entry, index) => { const inSection = !entry.section || !section || entry.section === section; return <View key={entry.id} style={{ gap: 8 }}><Text style={ui.header}>Class {index + 1}</Text>{!inSection ? <Text style={ui.body}>This class belongs to another section and will not be saved.</Text> : null}<View style={ui.row}><Choice title="Include" selected={entry.include === true} disabled={busy} onPress={() => change({ ...entry, include: true })} /><Choice title="Exclude" selected={entry.include === false} disabled={busy} onPress={() => change({ ...entry, include: false })} /></View>{entry.include === null ? <Text style={ui.error}>Choose Include or Exclude for this unlabelled class.</Text> : null}<EntryEditor disabled={busy} entry={entry} onChange={change} showErrors={submitted && entry.include === true && inSection} /></View>; })}
    <OffsetPicker disabled={busy} value={offset} onChange={setOffset} />
    {submitted ? validateDraft(entries, section).map((e, i) => <Text key={i} style={ui.error}>{e}</Text>) : null}
    {error ? <Text accessibilityLiveRegion="polite" style={ui.error}>{error}</Text> : null}
    <Button title={busy ? 'Saving timetable…' : 'Save & activate'} loading={busy} disabled={busy} onPress={() => void save()} />
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}
