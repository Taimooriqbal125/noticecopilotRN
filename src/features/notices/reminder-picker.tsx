import { Text, TextInput, View } from 'react-native';
export function ReminderPicker({ value, onChange }: { value: Date; onChange: (value: Date) => void }) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  const time = `${pad(value.getHours())}:${pad(value.getMinutes())}`;
  return <View style={{ gap: 8 }}><Text>Local date (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Reminder date YYYY-MM-DD" defaultValue={date} onEndEditing={(e) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.nativeEvent.text); if (m) { const d = new Date(value); d.setFullYear(+m[1], +m[2] - 1, +m[3]); onChange(d); } }} /><Text>Local time (HH:MM)</Text><TextInput accessibilityLabel="Reminder time HH:MM" defaultValue={time} onEndEditing={(e) => { const m = /^(\d{2}):(\d{2})$/.exec(e.nativeEvent.text); if (m && +m[1] < 24 && +m[2] < 60) { const d = new Date(value); d.setHours(+m[1], +m[2], 0, 0); onChange(d); } }} /></View>;
}
