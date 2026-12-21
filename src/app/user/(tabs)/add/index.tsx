import { Ionicons } from '@react-native-vector-icons/ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, type Href } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { extractNotice, messages, validateImage } from '@/features/notices/extraction';

import { putExtraction } from '@/features/notices/review-memory';

type Mode = 'text' | 'image';
export default function AddScreen() {

  const [mode, setMode] = useState<Mode>('text');
  const [text, setText] = useState('');
  const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const valid = mode === 'text' ? text.trim().length > 0 && text.trim().length <= 8000 : image !== null;

  const changeMode = (next: Mode) => { setMode(next); setError(null); Keyboard.dismiss(); };
  const pickImage = async (camera: boolean) => {
    try {
      if (camera && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setError('Camera access is needed to take a photo. Enable it in your device settings.'); return; }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 1 };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      await validateImage(result.assets[0]);
      setImage(result.assets[0]); setError(null);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      setError([messages.type, messages.size, messages.unreadable].includes(message) ? message : 'Could not select that image. Try again.');
    }
  };
  const submit = async () => {
    if (busy.current) return;
    const trimmed = text.trim();
    if (mode === 'text' && !trimmed) { setError('Paste notice text to continue.'); return; }
    if (mode === 'text' && trimmed.length > 8000) { setError('Notice text must be 8,000 characters or fewer.'); return; }
    if (mode === 'image' && !image) { setError('Choose a poster image to continue.'); return; }
    Keyboard.dismiss(); busy.current = true; setLoading(true); setError(null);
    try {
      const extraction = await extractNotice(mode === 'text' ? { text: trimmed } : { image: image! });
      const key = Crypto.randomUUID();
      putExtraction(key, extraction);
      router.push({ pathname: '/user/review-plan', params: { extraction: key } } as unknown as Href);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : messages.generic);
    } finally { busy.current = false; setLoading(false); }
  };
  const textError = mode === 'text' && text.trim().length > 8000 ? 'Notice text must be 8,000 characters or fewer.' : error;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.appBar}><View style={styles.appIcon}><Ionicons name="document-text-outline" color="#52664E" size={20} /></View><Text style={styles.appTitle}>Campus Notice Copilot</Text></View>
      {loading ? <View style={styles.processing} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <View style={styles.processingIcon}><Ionicons name="scan-outline" size={62} color="#52664E" /></View>
        <Text style={styles.processingTitle}>AI is reading your notice…</Text>
        <Text style={styles.support}>Finding the details you can review.</Text>
        <ActivityIndicator color="#52664E" style={styles.processingSpinner} />
      </View> : <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>NOTICE PLANNER</Text>
        <Text accessibilityRole="header" style={styles.heading}>Add a notice</Text>
        <Text style={styles.support}>Paste an announcement or select a poster to find its details.</Text>
        <View style={styles.segment} accessibilityLabel="Input mode">
          <ModeButton label="Paste text" icon="document-text-outline" selected={mode === 'text'} onPress={() => changeMode('text')} />
          <ModeButton label="Poster image" icon="image-outline" selected={mode === 'image'} onPress={() => changeMode('image')} />
        </View>
        {mode === 'text' ? <View>
          <View style={styles.labelRow}><Text style={styles.label}>Notice text</Text><Text style={styles.counter}>{text.length} / 8,000</Text></View>
          <TextInput multiline textAlignVertical="top" value={text} onChangeText={(value) => { setText(value); setError(null); }} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholder="Example: Applications close Friday at 5 PM…" placeholderTextColor="#8A8D84" accessibilityLabel="Notice text" style={[styles.input, focused && styles.inputFocused, textError && styles.inputError]} />
          {textError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{textError}</Text> : null}
        </View> : <View>
          <Text style={styles.label}>Poster image</Text>
          <Text style={styles.helper}>Choose one JPEG or PNG poster (up to 5 MB).</Text>
          <View style={styles.uploadBox}>
            <View style={styles.uploadIcon}><Ionicons name="image-outline" size={27} color="#52664E" /></View>
            {image ? <View style={styles.selected}><Ionicons name="document-attach-outline" size={20} color="#52664E" /><Text numberOfLines={2} style={styles.filename}>{image.fileName ?? 'Selected poster'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Remove selected image" onPress={() => { setImage(null); setError(null); }} hitSlop={10}><Ionicons name="close-circle-outline" size={24} color="#5F6259" /></Pressable></View> : <Text style={styles.uploadHint}>Select a poster to get started</Text>}
            <View style={styles.imageActions}><Pressable accessibilityRole="button" onPress={() => void pickImage(false)} style={styles.outlineButton}><Ionicons name="images-outline" size={17} color="#52664E" /><Text style={styles.outlineText}>Choose image</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void pickImage(true)} style={styles.outlineButton}><Ionicons name="camera-outline" size={17} color="#52664E" /><Text style={styles.outlineText}>Take photo</Text></Pressable></View>
          </View>
          {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        </View>}
        <View style={styles.note}><Ionicons name="information-circle-outline" size={19} color="#52664E" /><Text style={styles.noteText}>You’ll be able to review the details before saving.</Text></View>
      </ScrollView>}
      <View style={styles.bottom}><Pressable accessibilityRole="button" accessibilityState={{ disabled: !valid || loading }} disabled={!valid || loading} onPress={() => void submit()} style={[styles.button, (!valid || loading) && styles.buttonDisabled]}>{loading ? <><ActivityIndicator size="small" color="#fff" /><Text style={styles.buttonText}>Extracting…</Text></> : <><Text style={styles.buttonText}>{mode === 'text' ? 'Extract details' : 'Extract from image'}</Text><Ionicons name="arrow-forward" size={19} color="#fff" /></>}</Pressable></View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function ModeButton({ label, icon, selected, onPress }: { label: string; icon: 'document-text-outline' | 'image-outline'; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress} style={[styles.modeButton, selected && styles.modeSelected]}><Ionicons name={icon} size={18} color={selected ? '#52664E' : '#777A72'} /><Text style={[styles.modeText, selected && styles.modeTextSelected]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F5EF' }, fill: { flex: 1 }, appBar: { height: 62, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: '#DCD9D0' }, appIcon: { width: 32, height: 32, borderRadius: 6, backgroundColor: '#E5EBE0', alignItems: 'center', justifyContent: 'center' }, appTitle: { fontSize: 15, color: '#252821', fontWeight: '700' },
  content: { paddingHorizontal: 20, paddingTop: 30, paddingBottom: 30, width: '100%', maxWidth: 640, alignSelf: 'center', flexGrow: 1 }, eyebrow: { color: '#52664E', fontSize: 10, fontWeight: '800', letterSpacing: 1.4, marginBottom: 10 }, heading: { fontSize: 32, lineHeight: 39, color: '#252821', fontWeight: '700', letterSpacing: -0.8 }, support: { fontSize: 15, color: '#5F6259', lineHeight: 23, marginTop: 8 },
  segment: { flexDirection: 'row', backgroundColor: '#EAE9E2', borderRadius: 9, padding: 4, marginTop: 28, marginBottom: 28 }, modeButton: { flex: 1, minHeight: 43, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, borderRadius: 6 }, modeSelected: { backgroundColor: '#FFFEFA' }, modeText: { color: '#666A61', fontWeight: '600', fontSize: 13 }, modeTextSelected: { color: '#40553D', fontWeight: '700' },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 }, label: { color: '#252821', fontSize: 14, fontWeight: '700' }, counter: { color: '#777B71', fontSize: 11 }, input: { minHeight: 200, backgroundColor: '#FFFEFA', borderColor: '#D3D0C6', borderWidth: 1, borderRadius: 8, color: '#252821', fontSize: 15, lineHeight: 23, padding: 15 }, inputFocused: { borderColor: '#52664E' }, inputError: { borderColor: '#A03932' }, error: { color: '#A03932', fontSize: 13, lineHeight: 19, marginTop: 9 }, helper: { color: '#5F6259', fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 14 },
  uploadBox: { borderWidth: 1, borderColor: '#D3D0C6', borderRadius: 8, backgroundColor: '#FFFEFA', padding: 20, alignItems: 'center' }, uploadIcon: { backgroundColor: '#EEF2EB', width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' }, uploadHint: { color: '#5F6259', fontSize: 13, marginTop: 12 }, imageActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 9, marginTop: 18 }, outlineButton: { minHeight: 43, borderWidth: 1, borderColor: '#A7B2A1', borderRadius: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, outlineText: { color: '#40553D', fontWeight: '700', fontSize: 13 }, selected: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 15 }, filename: { color: '#252821', fontSize: 13, flexShrink: 1 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 22 }, noteText: { color: '#5F6259', fontSize: 13, lineHeight: 19, flex: 1 }, bottom: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1, borderColor: '#DCD9D0', backgroundColor: '#F7F5EF' }, button: { maxWidth: 600, width: '100%', alignSelf: 'center', height: 52, borderRadius: 8, backgroundColor: '#52664E', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, buttonDisabled: { opacity: 0.55 }, buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' }, processing: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }, processingIcon: { width: 130, height: 130, borderRadius: 65, backgroundColor: '#E7EDE2', alignItems: 'center', justifyContent: 'center', marginBottom: 25 }, processingTitle: { color: '#252821', fontSize: 22, fontWeight: '700', textAlign: 'center' }, processingSpinner: { marginTop: 22 },
});
