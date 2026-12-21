import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { alarmAvailable, alarmStatus, cancelAudibleAlarm, openAlarmSettings, setAudibleAlarm, stopAudibleAlarm } from './native-alarm';

type Status = Awaited<ReturnType<typeof alarmStatus>>;
export function AlarmControls({ date, title, source }: { date: Date | null; title: string; source: string }) {
  const [status, setStatus] = useState<Status | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const lock = useRef(false);
  const refresh = useCallback(async () => { if (!alarmAvailable) return; try { setStatus(await alarmStatus()); } catch { setError('Could not check alarm status. Try again.'); } }, []);
  useFocusEffect(useCallback(() => { void refresh(); const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); }); return () => sub.remove(); }, [refresh]));
  const run = async (action: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setBusy(true); setError('');
    try { await action(); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not update the alarm. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  if (!alarmAvailable) return <View style={styles.box}><Text style={styles.heading}>Audible alarm</Text><Text style={styles.text}>{Platform.OS === 'ios' ? 'Audible alarms are not available on iOS in this app.' : Platform.OS === 'android' ? 'Audible alarms require an Android development build.' : 'Audible alarms are available only in the Android app.'}</Text></View>;
  return <View style={styles.box}><Text style={styles.heading}>Audible alarm</Text><Text style={styles.text}>One audible alarm can be set at a time. It rings until you press Stop. Regular reminders are separate.</Text>
    {status?.pending ? <Text style={styles.text}>Alarm set for {new Date(status.time).toLocaleString()}.</Text> : null}
    {status?.ringing ? <Text accessibilityLiveRegion="polite" style={styles.heading}>Alarm ringing</Text> : null}
    {status && !status.exactAllowed ? <><Text style={styles.text}>Allow exact alarms in Android settings to use this feature.</Text><Action label="Open alarm settings" disabled={busy} onPress={() => void run(openAlarmSettings)} /></> : null}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    {busy ? <ActivityIndicator color="#52664E" /> : null}
    {status?.ringing ? <Action label="Stop alarm" disabled={busy} onPress={() => void run(stopAudibleAlarm)} /> : status?.pending ? <Action label="Cancel scheduled alarm" disabled={busy} onPress={() => void run(cancelAudibleAlarm)} /> : <Action label="Set audible alarm" disabled={busy || !date || !status || !status.exactAllowed} onPress={() => { if (date) void run(() => setAudibleAlarm(date, title, source)); }} />}
    {!date ? <Text style={styles.text}>Choose a future reminder time to set an alarm.</Text> : null}
  </View>;
}
function Action({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.button, disabled && { opacity: 0.5 }]}><Text style={styles.buttonText}>{label}</Text></Pressable>; }
const styles = StyleSheet.create({ box: { backgroundColor: '#E9EFE5', padding: 14, borderRadius: 8, gap: 9, marginTop: 12 }, heading: { color: '#252821', fontSize: 15, fontWeight: '700' }, text: { color: '#5F6259', fontSize: 13, lineHeight: 19 }, error: { color: '#9C302B', fontSize: 13, lineHeight: 19 }, button: { borderWidth: 1, borderColor: '#A8B4A1', borderRadius: 8, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }, buttonText: { color: '#40553D', fontWeight: '700' } });
