import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

export function ReminderPicker({ value, onChange }: { value: Date; onChange: (value: Date) => void }) {
  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  return <View style={{ gap: 8 }}>
    <Pressable accessibilityRole="button" onPress={() => setMode('date')} style={{ padding: 12, backgroundColor: '#FFFEFA', borderWidth: 1, borderColor: '#DCD9D0', borderRadius: 8 }}><Text>Select date: {value.toLocaleDateString()}</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => setMode('time')} style={{ padding: 12, backgroundColor: '#FFFEFA', borderWidth: 1, borderColor: '#DCD9D0', borderRadius: 8 }}><Text>Select time: {value.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text></Pressable>
    {mode ? <><DateTimePicker value={value} mode={mode} onChange={(_, date) => { if (Platform.OS !== 'ios') setMode(null); if (date) onChange(date); }} />{Platform.OS === 'ios' ? <Pressable onPress={() => setMode(null)}><Text>Done selecting</Text></Pressable> : null}</> : null}
  </View>;
}
