import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listSavedNotices, type SavedNotice } from '@/features/notices/saved-notices';
import { Choice, ui } from '@/features/timetable/components';
import { SavedTimetables } from '@/features/timetable/saved-timetables';

export default function SavedScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [selected, setSelected] = useState<'notices' | 'timetables'>(tab === 'timetables' ? 'timetables' : 'notices');
  const [items, setItems] = useState<SavedNotice[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(false);
  useFocusEffect(useCallback(() => { if (tab === 'timetables') { setSelected('timetables'); router.setParams({ tab: undefined }); } }, [tab]));
  useFocusEffect(useCallback(() => { let active = true; setLoading(true); setError(false); void listSavedNotices().then(data => { if (active) setItems(data); }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []));
  return <SafeAreaView style={ui.safe} edges={['top']}><ScrollView contentContainerStyle={ui.content}><Text style={ui.title}>Saved</Text><View style={ui.row}><Choice title="Notices" selected={selected === 'notices'} onPress={() => setSelected('notices')} /><Choice title="Timetables" selected={selected === 'timetables'} onPress={() => setSelected('timetables')} /></View>
    {selected === 'timetables' ? <SavedTimetables /> : loading ? <ActivityIndicator color="#52664E" /> : error ? <Text style={ui.error}>Could not load saved notices. Please return to this tab and try again.</Text> : items.length === 0 ? <Text style={ui.body}>Your saved notices will appear here.</Text> : items.map(item => <Pressable accessibilityRole="button" key={item.id} onPress={() => router.push({ pathname: '/user/review-plan', params: { savedId: item.id } } as unknown as Href)} style={ui.card}><Text style={ui.label}>{item.extraction.title || 'Untitled notice'}</Text><Text style={ui.body}>{item.extraction.deadline || 'Deadline not found in this notice.'}</Text><Text style={ui.body}>Saved {new Date(item.savedAt).toLocaleDateString()}</Text></Pressable>)}
  </ScrollView></SafeAreaView>;
}
