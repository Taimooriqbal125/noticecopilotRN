import { Ionicons } from '@react-native-vector-icons/ionicons';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlarmControls } from '@/features/alarms/alarm-controls';
import type { ExtractedNotice } from '@/features/notices/extraction';
import { loadProfile, type StudentProfile } from '@/features/profile/profile-storage';
import { ReminderPicker } from '@/features/notices/reminder-picker';
import { getExtraction, removeExtraction } from '@/features/notices/review-memory';
import { getSavedNotice, saveNotice } from '@/features/notices/saved-notices';
import { publishShare, type SharePayload, type ShareResult, validHttps } from '@/features/notices/sharing';

type Draft = { title: string; deadline: string; deadlineSource: string; requiredFields: string; nextSteps: string; formUrl: string };
const lines = (value: string) => value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const draftOf = (n: ExtractedNotice): Draft => ({ title: n.title ?? '', deadline: n.deadline ?? '', deadlineSource: n.deadlineSource ?? '', requiredFields: n.requiredFields.join('\n'), nextSteps: n.nextSteps.join('\n'), formUrl: n.formUrl ?? '' });
const emptyDraft: Draft = { title: '', deadline: '', deadlineSource: '', requiredFields: '', nextSteps: '', formUrl: '' };

export default function ReviewPlanScreen() {
  const { extraction: key, savedId } = useLocalSearchParams<{ extraction?: string; savedId?: string }>();
  const initial = key ? getExtraction(key) : undefined;
  const [notice, setNotice] = useState<ExtractedNotice | null>(initial ?? null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const profileRequest = useRef(0);
  const [draft, setDraft] = useState<Draft>(initial ? draftOf(initial) : emptyDraft);
  const [loadingNotice, setLoadingNotice] = useState(!!savedId);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [imageReviewed, setImageReviewed] = useState(false);
  const [linkReviewed, setLinkReviewed] = useState(false);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(!!savedId);
  const [reminderVisible, setReminderVisible] = useState(false);
  const [reminderDate, setReminderDate] = useState(() => new Date(Date.now() + 3600000));
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderMessage, setReminderMessage] = useState('');
  const [preview, setPreview] = useState(false);
  const [shareDraft, setShareDraft] = useState<Draft>(emptyDraft);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState('');
  const [shared, setShared] = useState<ShareResult | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const saveId = useRef(Crypto.randomUUID());
  const savedAt = useRef<string | null>(null);
  const saveLock = useRef(false); const shareLock = useRef(false); const reminderLock = useRef(false);
  const readOnly = !!savedId;

  const refreshProfile = useCallback(async () => {
    const request = ++profileRequest.current;
    setProfileLoading(true); setProfileError(false);
    try { const data = await loadProfile(); if (profileRequest.current === request) setProfile(data); }
    catch { if (profileRequest.current === request) { setProfile(null); setProfileError(true); } }
    finally { if (profileRequest.current === request) setProfileLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void refreshProfile(); return () => { profileRequest.current += 1; }; }, [refreshProfile]));

  useEffect(() => {
    if (!savedId) return;
    let mounted = true;
    void getSavedNotice(savedId).then((result) => {
      if (!mounted) return;
      if (!result) { setLoadError('This saved notice could not be found.'); return; }
      setNotice(result.extraction); setDraft(draftOf(result.extraction));
    }).catch(() => { if (mounted) setLoadError('Could not load this saved notice. Please try again.'); }).finally(() => { if (mounted) setLoadingNotice(false); });
    return () => { mounted = false; };
  }, [savedId]);
  useEffect(() => () => { if (key) removeExtraction(key); }, [key]);
  const imageNeedsReview = notice?.meta?.extractionMode === 'image' || notice?.meta?.reviewRequired === true;
  const mayAct = !imageNeedsReview || imageReviewed;
  const update = (field: keyof Draft, value: string) => { if (saveLock.current) return; setDraft((old) => ({ ...old, [field]: value })); setImageReviewed(false); if (field === 'formUrl') setLinkReviewed(false); setSaved(false); };
  const current = (): ExtractedNotice => ({ title: draft.title.trim() || null, deadline: draft.deadline.trim() || null, deadlineSource: draft.deadlineSource.trim() || null, formUrl: draft.formUrl.trim() || null, requiredFields: lines(draft.requiredFields), nextSteps: lines(draft.nextSteps), meta: notice?.meta });
  const copy = async (value: string) => { try { await Clipboard.setStringAsync(value); setCopied('Copied.'); setTimeout(() => setCopied(''), 2500); } catch { setCopied('Could not copy. Please try again.'); } };
  const save = async () => {
    if (saveLock.current) return;
    saveLock.current = true; setSaving(true); setError('');
    try { savedAt.current ??= new Date().toISOString(); await saveNotice({ id: saveId.current, savedAt: savedAt.current, extraction: current() }); setSaved(true); }
    catch { setError('Could not save this notice. Your edits are still here; try again.'); }
    finally { saveLock.current = false; setSaving(false); }
  };
  const schedule = async () => {
    if (reminderLock.current || !mayAct) return;
    if (reminderDate.getTime() <= Date.now()) { setReminderMessage('Choose a date and time in the future.'); return; }
    if (Platform.OS === 'web') { setReminderMessage('Reminders are available in the mobile app.'); return; }
    reminderLock.current = true; setReminderBusy(true); setReminderMessage('');
    try {
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('notice-reminders', { name: 'Notice reminders', importance: 3 });
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted) { setReminderMessage('Notifications are disabled. Allow notifications in your device settings to set a reminder.'); return; }
      await Notifications.scheduleNotificationAsync({ content: { title: draft.title.trim() || 'Campus notice reminder', body: 'Review your campus notice.' }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderDate, channelId: 'notice-reminders' } });
      setReminderMessage(`Reminder set for ${reminderDate.toLocaleString()}.`);
    } catch { setReminderMessage('Could not set the reminder. Check notification settings and try again.'); }
    finally { reminderLock.current = false; setReminderBusy(false); }
  };
  const openPreview = () => { if (!mayAct) return; setShareDraft({ ...draft }); setPreview(true); setShareError(''); setShared(null); };
  const publish = async () => {
    if (shareLock.current || !mayAct) return;
    if (Date.now() < retryAt) { setShareError(`Please wait ${Math.ceil((retryAt - Date.now()) / 1000)} seconds before retrying.`); return; }
    const payload: SharePayload = { title: shareDraft.title.trim(), deadline: shareDraft.deadline.trim() || null, requiredFields: lines(shareDraft.requiredFields), nextSteps: lines(shareDraft.nextSteps), formUrl: shareDraft.formUrl.trim() || null };
    if (!payload.title) { setShareError('Add a title before sharing.'); return; }
    if (payload.formUrl && !validHttps(payload.formUrl)) { setShareError('Enter a valid HTTPS registration link without a username or password.'); return; }
    const serialized = JSON.stringify(payload);
    if (!attempt.current || attempt.current.payload !== serialized) attempt.current = { payload: serialized, key: Crypto.randomUUID() };
    shareLock.current = true; setShareBusy(true); setShareError('');
    try { setShared(await publishShare(payload, attempt.current.key)); }
    catch (reason) { setShareError(reason instanceof Error ? reason.message : 'Could not create the share link. Please try again.'); if (reason && typeof reason === 'object' && 'retryAt' in reason && typeof reason.retryAt === 'number') setRetryAt(reason.retryAt); }
    finally { shareLock.current = false; setShareBusy(false); }
  };
  if (loadingNotice) return <SafeAreaView style={styles.center}><ActivityIndicator color="#52664E" /></SafeAreaView>;
  if (!notice) return <SafeAreaView style={styles.center}><Text>{loadError ?? 'This review is no longer available. Return to Add Notice and try again.'}</Text><Button label="Go back" onPress={() => router.back()} /></SafeAreaView>;
  return <SafeAreaView style={styles.safe}><KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.bar}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}><Ionicons name="arrow-back" size={23} color="#252821" /></Pressable><Text style={styles.barTitle}>Review notice</Text>{!readOnly && !preview ? <Pressable accessibilityRole="button" disabled={saving} onPress={() => setEditing(!editing)}><Text style={styles.link}>{editing ? 'Done' : 'Edit'}</Text></Pressable> : <View style={{ width: 36 }} />}</View>
    <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      {preview ? <>
        <Text style={styles.eyebrow}>SHARE PREVIEW</Text><Text style={styles.heading}>Review before sharing</Text>
        <Text style={styles.body}>Anyone with the link can view this summary. The link expires after 90 days. Remove private details; required details should be labels, not personal values.</Text>
        {(['title', 'deadline', 'requiredFields', 'nextSteps', 'formUrl'] as const).map((field) => <Field key={field} label={{ title: 'Title', deadline: 'Deadline', requiredFields: 'Required details (one per line)', nextSteps: 'Next steps (one per line)', formUrl: 'Registration URL' }[field]} value={shareDraft[field]} editing onChange={(value) => { setShareDraft((old) => ({ ...old, [field]: value })); setShared(null); }} empty="" />)}
        {shareError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{shareError}</Text> : null}
        {shared ? <View style={styles.callout}><Text style={styles.sectionTitle}>Share link created</Text><Text selectable style={styles.body}>{shared.shareUrl}</Text><Text style={styles.body}>Expires: {new Date(shared.expiresAt).toLocaleString()}</Text><Button label="Copy Link" onPress={() => void copy(shared.shareUrl)} /><Button label="Share Again" onPress={() => void Share.share({ message: shared.shareUrl }).catch(() => setShareError('Could not open sharing. Please try again.'))} /></View> : <Button label={shareBusy ? 'Creating link…' : 'Create share link'} onPress={() => void publish()} disabled={shareBusy} loading={shareBusy} />}
        <Button label="Back to notice" onPress={() => setPreview(false)} disabled={shareBusy} secondary />
        {shareError.includes('conflicts') ? <Button label="Start a fresh attempt" onPress={() => { attempt.current = null; setShareError(''); }} secondary /> : null}
      </> : <>
        <Text style={styles.eyebrow}>{readOnly ? 'SAVED NOTICE' : 'YOUR NOTICE PLAN'}</Text><Text style={styles.heading}>Review the details</Text><Text style={styles.body}>Check the information against the original notice before acting.</Text>
        {imageNeedsReview ? <View style={styles.callout}><Text style={styles.sectionTitle}>Review against the image</Text><Text style={styles.body}>{notice.meta?.reviewMessage || 'Check these details against the poster before continuing.'}</Text><Check label="I reviewed these details against the image." checked={imageReviewed} onPress={() => setImageReviewed(!imageReviewed)} /></View> : null}
        <Field label="Title" value={draft.title} empty="Title not found." editing={editing} onChange={(v) => update('title', v)} copy={copy} />
        <Field label="Deadline" value={draft.deadline} empty="Deadline not found in this notice." editing={editing} onChange={(v) => update('deadline', v)} copy={copy} />
        <Field label="Supporting deadline text" value={draft.deadlineSource} empty="Supporting deadline text not found." editing={editing} onChange={(v) => update('deadlineSource', v)} copy={copy} />
        <Field label="Required details" value={draft.requiredFields} empty="No items returned." editing={editing} onChange={(v) => update('requiredFields', v)} copy={copy} list />
        <Field label="Next steps" value={draft.nextSteps} empty="No items returned." editing={editing} onChange={(v) => update('nextSteps', v)} copy={copy} list />
        <Field label="Registration URL" value={draft.formUrl} empty="Registration link not found." editing={editing} onChange={(v) => update('formUrl', v)} copy={copy} />
        <View style={styles.field}>
          <Text style={styles.sectionTitle}>Saved profile details</Text>
          <Text style={styles.body}>Copy a detail only when you need it.</Text>
          {profileLoading ? <ActivityIndicator accessibilityLabel="Loading saved profile details" color="#52664E" /> : profileError ? <><Text style={styles.error}>Could not load saved details. Try again.</Text>{Platform.OS === 'web' ? <Text style={styles.body}>Saved profile details are available in the mobile app.</Text> : <Button label="Try again" secondary onPress={() => void refreshProfile()} />}</> : profile && (profile.name || profile.email || profile.phone) ? (['name', 'email', 'phone'] as const).map((field) => profile[field] ? <View key={field} style={styles.valueRow}><View style={{ flex: 1 }}><Text style={styles.muted}>{field === 'name' ? 'Name' : field === 'email' ? 'Email' : 'Phone'}</Text><Text selectable style={styles.value}>{profile[field]}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`Copy ${field}`} onPress={() => void copy(profile[field]!)}><Ionicons name="copy-outline" size={19} color="#52664E" /></Pressable></View> : null) : <Button label="Add saved profile details" secondary onPress={() => router.push('/user/profile')} />}
        </View>
        {draft.formUrl.trim() ? <View><Check label="I checked this link against the notice." checked={linkReviewed} onPress={() => setLinkReviewed(!linkReviewed)} /><Text style={styles.body}>{validHttps(draft.formUrl.trim()) ? 'Only open a link you trust.' : 'Enter a valid HTTPS link without a username or password.'}</Text><Button label="Copy link" onPress={() => void copy(draft.formUrl.trim())} secondary /><Button label="Open in browser" disabled={!mayAct || !linkReviewed || !validHttps(draft.formUrl.trim())} onPress={() => void WebBrowser.openBrowserAsync(draft.formUrl.trim()).catch(() => setError('Could not open this link. Please try again.'))} secondary /></View> : null}
        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        {!readOnly ? <Button label={saving ? 'Saving notice…' : saved ? 'Notice saved' : 'Save Notice'} disabled={saving || saved} loading={saving} onPress={() => void save()} /> : null}
        <Button label="Set Reminder" disabled={!mayAct} onPress={() => setReminderVisible(!reminderVisible)} secondary />
        {reminderVisible ? <View style={styles.callout}><Text style={styles.sectionTitle}>Choose a reminder</Text><Text style={styles.body}>Choose your own date and time; the extracted deadline is reference text only.</Text><ReminderPicker value={reminderDate} onChange={(v) => { setReminderDate(v); setReminderMessage(''); }} />{mayAct ? <AlarmControls date={reminderDate} title={draft.title.trim() || "Campus notice alarm"} source={`notice:${savedId ?? key ?? "draft"}`} /> : null}{reminderMessage ? <Text accessibilityLiveRegion="polite" style={styles.body}>{reminderMessage}</Text> : null}<Button label={reminderBusy ? 'Setting reminder…' : 'Schedule reminder'} disabled={reminderBusy || !mayAct} loading={reminderBusy} onPress={() => void schedule()} /></View> : null}
        <Button label="Share Notice" disabled={!mayAct} onPress={openPreview} secondary />
      </>}
      {copied ? <Text accessibilityLiveRegion="polite" style={styles.copied}>{copied}</Text> : null}
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}

function Field({ label, value, empty, editing, onChange, copy, list }: { label: string; value: string; empty: string; editing: boolean; onChange: (v: string) => void; copy?: (v: string) => void; list?: boolean }) {
  return <View style={styles.field}><Text style={styles.sectionTitle}>{label}</Text>{editing ? <><TextInput accessibilityLabel={label} multiline value={value} onChangeText={onChange} placeholder={empty} placeholderTextColor="#777B71" style={styles.input} />{copy && value.trim() ? (list ? lines(value) : [value]).map((item, index) => <Pressable key={`${item}-${index}`} accessibilityRole="button" accessibilityLabel={`Copy ${label}${list ? ` item ${index + 1}` : ""}`} onPress={() => copy(item)} style={styles.valueRow}><Text style={styles.link}>Copy {list ? item : label}</Text><Ionicons name="copy-outline" size={17} color="#52664E" /></Pressable>) : null}</> : value.trim() ? (list ? lines(value) : [value]).map((item, index) => <View key={`${item}-${index}`} style={styles.valueRow}><Text selectable style={styles.value}>{item}</Text>{copy ? <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${label}`} onPress={() => copy(item)}><Ionicons name="copy-outline" size={19} color="#52664E" /></Pressable> : null}</View>) : <Text style={styles.muted}>{empty}</Text>}</View>;
}
function Check({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) { return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={styles.check}><Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color="#52664E" /><Text style={styles.checkText}>{label}</Text></Pressable>; }
function Button({ label, onPress, disabled, secondary, loading }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean; loading?: boolean }) { return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}>{loading ? <ActivityIndicator color={secondary ? '#52664E' : '#fff'} /> : null}<Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text></Pressable>; }
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F5EF' }, fill: { flex: 1 }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#F7F5EF' }, bar: { height: 58, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#DCD9D0' }, barTitle: { color: '#252821', fontWeight: '700', fontSize: 17 }, link: { color: '#52664E', fontWeight: '700' }, content: { padding: 20, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }, eyebrow: { color: '#52664E', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }, heading: { color: '#252821', fontSize: 29, fontWeight: '700', marginTop: 8 }, body: { color: '#5F6259', fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 8 }, field: { paddingVertical: 17, borderBottomWidth: 1, borderColor: '#DCD9D0' }, sectionTitle: { color: '#252821', fontSize: 15, fontWeight: '700', marginBottom: 7 }, valueRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }, value: { flex: 1, color: '#343831', fontSize: 15, lineHeight: 22 }, muted: { color: '#777B71', fontSize: 14 }, input: { minHeight: 48, borderWidth: 1, borderColor: '#D3D0C6', backgroundColor: '#FFFEFA', borderRadius: 8, padding: 12, color: '#252821', fontSize: 15 }, callout: { backgroundColor: '#E9EFE5', borderRadius: 8, padding: 15, marginTop: 18, marginBottom: 10 }, check: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }, checkText: { color: '#354431', flex: 1, lineHeight: 20 }, button: { minHeight: 50, marginTop: 12, backgroundColor: '#52664E', borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 }, buttonText: { color: '#fff', fontWeight: '700', fontSize: 14 }, secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#A8B4A1' }, secondaryText: { color: '#40553D' }, disabled: { opacity: 0.5 }, error: { color: '#A03932', fontSize: 14, lineHeight: 20, marginTop: 12 }, copied: { color: '#40553D', marginTop: 15, fontWeight: '700' },
});
