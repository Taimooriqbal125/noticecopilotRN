import { Ionicons } from '@react-native-vector-icons/ionicons';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { validateImage, messages } from '@/features/notices/extraction';
import { Button, ui } from '@/features/timetable/components';
import { extractTimetable, putDraft } from '@/features/timetable/extraction';
import { reconcileReminders } from '@/features/timetable/reminders';
import { listTimetables } from '@/features/timetable/storage';

export default function TimetableScreen() {
  const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [active, setActive] = useState(false); const [checking, setChecking] = useState(true); const [statusOK, setStatusOK] = useState(false);
  const [busy, setBusy] = useState(false); const [processing, setProcessing] = useState(false); const [error, setError] = useState(''); const lock = useRef(false);
  useFocusEffect(useCallback(() => { let mounted = true; setChecking(true); void (async () => { try { await reconcileReminders(); const tables = await listTimetables(); if (mounted) { setActive(tables.some(t => t.active)); setStatusOK(true); setError(''); } } catch { if (mounted) { setStatusOK(false); setError('Could not load timetable status. Please try again.'); } } finally { if (mounted) setChecking(false); } })(); return () => { mounted = false; }; }, []));
  const retryStatus = async () => { setChecking(true); try { await reconcileReminders(); const tables = await listTimetables(); setActive(tables.some(t => t.active)); setStatusOK(true); setError(''); } catch { setStatusOK(false); setError('Could not load timetable status. Please try again.'); } finally { setChecking(false); } };
  const pick = async (camera: boolean) => {
    if (lock.current || active || checking || !statusOK) return;
    lock.current = true; setBusy(true); setError('');
    try {
      if (camera && Platform.OS !== 'web') { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) throw new Error('Enable camera access in device settings to take a photo.'); }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled) { await validateImage(result.assets[0]); setImage(result.assets[0]); }
    } catch (e) { const m = e instanceof Error ? e.message : ''; setError([messages.type, messages.size, messages.unreadable, 'Enable camera access in device settings to take a photo.'].includes(m) ? m : 'Could not select that image. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const submit = async () => {
    if (lock.current || !image || active || checking || !statusOK) return;
    lock.current = true; setBusy(true); setProcessing(true); setError('');
    try { const draft = await extractTimetable(image); const key = Crypto.randomUUID(); putDraft(key, draft); router.push({ pathname: '/user/timetable-review', params: { draft: key } } as unknown as Href); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not read this timetable. Please try again.'); }
    finally { lock.current = false; setBusy(false); setProcessing(false); }
  };
  return <SafeAreaView style={ui.safe} edges={['top']}><ScrollView contentContainerStyle={ui.content}>
    <Text accessibilityRole="header" style={ui.header}>Timetable</Text>
    {processing ? <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ alignItems: 'center', paddingVertical: 100, gap: 18 }}><Ionicons name="scan-outline" size={64} color="#52664E" /><Text style={ui.header}>AI is reading your timetable...</Text><ActivityIndicator color="#52664E" /></View> : <><Text style={ui.title}>Upload a timetable</Text><Text style={ui.body}>Choose a JPEG or PNG image up to 5 MiB. You can review the extracted classes.</Text>
      {checking ? <ActivityIndicator color="#52664E" /> : active ? <Text style={ui.error}>Disable your current timetable in Saved &gt; Timetables to upload another.</Text> : null}
      {image ? <View style={ui.card}><Image source={{ uri: image.uri }} style={ui.image} resizeMode="contain" accessibilityLabel="Selected timetable image" /><Text style={ui.body}>{image.fileName ?? 'Selected image'}</Text><Button title="Remove image" secondary disabled={busy} onPress={() => { setImage(null); setError(''); }} /></View> : null}
      <Button title={image ? 'Replace from gallery' : 'Choose from gallery'} secondary disabled={busy || checking || active || !statusOK} onPress={() => { setError(''); void pick(false); }} />
      <Button title="Take a photo" secondary disabled={busy || checking || active || !statusOK} onPress={() => { setError(''); void pick(true); }} />
      {error ? <Text accessibilityLiveRegion="polite" style={ui.error}>{error}</Text> : null}
      {!statusOK && !checking ? <Button title="Retry loading timetable status" secondary onPress={() => void retryStatus()} /> : null}
      <Button title="Extract timetable" disabled={busy || checking || active || !statusOK || !image} onPress={() => void submit()} />
    </>}
  </ScrollView></SafeAreaView>;
}
