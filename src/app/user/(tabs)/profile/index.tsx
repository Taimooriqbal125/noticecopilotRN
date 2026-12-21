import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { clearActiveRole } from '@/features/auth/model/session-slice';
import { clearProfile, EMPTY_PROFILE, loadProfile, saveProfile, type StudentProfile } from '@/features/profile/profile-storage';
import { useAppDispatch } from '@/store/hooks';

type FieldName = keyof StudentProfile;
export default function UserProfileScreen() {
  const dispatch = useAppDispatch();
  const [profile, setProfile] = useState<StudentProfile>({ ...EMPTY_PROFILE });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const locked = useRef(false);
  const sequence = useRef(0);

  const reload = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true); setLoadError(false); setFeedback(null);
    try { const result = await loadProfile(); if (sequence.current === current) setProfile(result); }
    catch { if (sequence.current === current) setLoadError(true); }
    finally { if (sequence.current === current) setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => {
    void reload();
    return () => { sequence.current += 1; };
  }, [reload]));

  const update = (key: FieldName, value: string) => setProfile(current => ({ ...current, [key]: value }));
  const act = async (clear: boolean) => {
    if (locked.current || loading || loadError) return;
    locked.current = true; setBusy(true); setFeedback(null);
    try {
      if (clear) { await clearProfile(); setProfile({ ...EMPTY_PROFILE }); setFeedback({ message: 'Saved details cleared.', error: false }); }
      else { const result = await saveProfile(profile); setProfile(result); setFeedback({ message: 'Saved on this device.', error: false }); }
    } catch { setFeedback({ message: clear ? 'Could not clear your details. Try again.' : 'Could not save your details. Try again.', error: true }); }
    finally { locked.current = false; setBusy(false); }
  };
  return <SafeAreaView style={styles.safe} edges={['top']}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
    <View style={styles.bar}><Text style={styles.barTitle}>Saved profile</Text></View>
    <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>ON THIS DEVICE ONLY</Text><Text accessibilityRole="header" style={styles.heading}>Your details</Text>
      <Text style={styles.description}>Saved details stay on this device. They are never sent with a notice. You can copy them when you choose.</Text>
      {loading ? <ActivityIndicator accessibilityLabel="Loading saved details" color="#52664E" style={styles.loader} /> : loadError ? <View style={styles.errorBox}><Text accessibilityLiveRegion="polite" style={styles.error}>Could not load saved details. Try again.</Text>{Platform.OS === 'web' ? <Text style={styles.description}>Secure device storage is unavailable in a web browser. Use the mobile app to save profile details.</Text> : null}<Pressable accessibilityRole="button" onPress={() => void reload()} style={styles.secondary}><Text style={styles.secondaryText}>Try again</Text></Pressable></View> : <>
        <ProfileInput label="Name" value={profile.name ?? ''} onChangeText={value => update('name', value)} editable={!busy} autoCapitalize="words" autoComplete="name" />
        <ProfileInput label="Email" value={profile.email ?? ''} onChangeText={value => update('email', value)} editable={!busy} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
        <ProfileInput label="Phone" value={profile.phone ?? ''} onChangeText={value => update('phone', value)} editable={!busy} autoComplete="tel" keyboardType="phone-pad" />
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void act(false)} style={[styles.primary, busy && styles.disabled]}>{busy ? <ActivityIndicator size="small" color="#fff" /> : null}<Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save on this device'}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void act(true)} style={[styles.secondary, busy && styles.disabled]}><Text style={styles.secondaryText}>Clear saved details</Text></Pressable>
        {feedback ? <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.snackbar, feedback.error && styles.errorBox]}><Text style={feedback.error ? styles.error : styles.feedback}>{feedback.message}</Text></View> : null}
      </>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => { dispatch(clearActiveRole()); router.replace('/role-select'); }} style={styles.roleButton}><Text style={styles.roleText}>Switch role</Text></Pressable>
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}

function ProfileInput({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...props} accessibilityLabel={label} style={styles.input} placeholderTextColor="#888C82" /></View>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F5EF' }, fill: { flex: 1 }, bar: { height: 58, justifyContent: 'center', paddingHorizontal: 20, borderBottomWidth: 1, borderColor: '#DCD9D0' }, barTitle: { color: '#252821', fontSize: 17, fontWeight: '700' },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 30, paddingBottom: 40 }, eyebrow: { color: '#52664E', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }, heading: { color: '#252821', fontSize: 30, fontWeight: '700', marginTop: 8 }, description: { color: '#5F6259', fontSize: 15, lineHeight: 23, marginTop: 9, marginBottom: 20 }, loader: { marginTop: 35 }, field: { gap: 8, marginBottom: 17 }, label: { color: '#252821', fontWeight: '700', fontSize: 14 }, input: { minHeight: 52, backgroundColor: '#FFFEFA', borderWidth: 1, borderColor: '#D3D0C6', borderRadius: 8, paddingHorizontal: 14, color: '#252821', fontSize: 16 },
  primary: { minHeight: 52, marginTop: 8, backgroundColor: '#52664E', borderRadius: 8, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' }, primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' }, secondary: { minHeight: 50, marginTop: 12, borderColor: '#A8B4A1', borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: '#40553D', fontSize: 14, fontWeight: '700' }, disabled: { opacity: 0.6 }, snackbar: { borderRadius: 8, marginTop: 16, padding: 14, backgroundColor: '#E9EFE5' }, feedback: { color: '#354431', fontSize: 14 }, errorBox: { backgroundColor: '#FAEDEB', borderRadius: 8, padding: 14 }, error: { color: '#9C302B', fontSize: 14, lineHeight: 20 }, roleButton: { alignSelf: 'center', marginTop: 32, padding: 10 }, roleText: { color: '#5F6259', fontSize: 14, textDecorationLine: 'underline' },
});
