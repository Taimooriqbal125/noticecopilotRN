import { Ionicons } from '@react-native-vector-icons/ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, FlatList, type NativeScrollEvent,
  type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text,
  useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { setActiveRole } from '@/features/auth/model/session-slice';
import { markOnboardingCompleted } from '@/features/onboarding/onboarding-storage';
import { useAppDispatch } from '@/store/hooks';

const slides = [
  { id: 'notice', title: 'Turn a campus notice into a plan.', description: 'Paste an announcement and find the deadline, what you need, and the next step.' },
  { id: 'details', title: 'Start with the notice.', description: 'Copy text from a campus email or announcement into one place.' },
  { id: 'plan', title: 'Know what to do next.', description: 'Review the extracted details and registration information before you act.' },
] as const;
type Slide = (typeof slides)[number];

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { readError } = useLocalSearchParams<{ readError?: string }>();
  const dispatch = useAppDispatch();
  const list = useRef<FlatList<Slide>>(null);
  const saving = useRef(false);
  const [index, setIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => subscription.remove();
  }, []);

  const finish = async () => {
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setSaveError(false);
    try {
      await markOnboardingCompleted();
      dispatch(setActiveRole('user'));
      router.replace('/user/home');
    } catch {
      setSaveError(true);
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  const next = () => {
    if (index === slides.length - 1) { void finish(); return; }
    const nextIndex = index + 1;
    setIndex(nextIndex);
    list.current?.scrollToOffset({ offset: nextIndex * width, animated: !reduceMotion });
  };
  const updateIndex = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.min(slides.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.shell}>
        <View style={styles.header}>
          <Text style={styles.brand}>CAMPUS NOTICE COPILOT</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Skip onboarding" accessibilityState={{ disabled: isSaving }} disabled={isSaving} onPress={() => void finish()} hitSlop={12}>
            <Text style={[styles.skip, isSaving && styles.disabled]}>Skip</Text>
          </Pressable>
        </View>
        <FlatList
          ref={list} data={slides} horizontal pagingEnabled scrollEnabled={!isSaving}
          showsHorizontalScrollIndicator={false} keyExtractor={(item) => item.id}
          onScroll={updateIndex} scrollEventThrottle={32} onMomentumScrollEnd={updateIndex}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          renderItem={({ item }) => <SlideContent slide={item} width={width} />}
          accessibilityLabel="Onboarding slides"
        />
        <View style={styles.footer}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>YOUR INTRODUCTION</Text>
            <Text style={styles.page} accessibilityLabel={`Slide ${index + 1} of ${slides.length}`}>{index + 1} / {slides.length}</Text>
          </View>
          <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 3, now: index + 1 }}>
            <View style={[styles.progress, { width: `${((index + 1) / slides.length) * 100}%` }]} />
          </View>
          {readError === '1' && !saveError ? <Text accessibilityLiveRegion="polite" style={styles.error}>We could not read the saved intro status. Finish this intro to try saving it again.</Text> : null}
          {saveError ? <Text accessibilityLiveRegion="polite" style={styles.error}>Could not save this setting. Please try again.</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={isSaving ? 'Saving onboarding completion' : index === 2 ? 'Get started' : 'Continue to next slide'} accessibilityState={{ disabled: isSaving }} disabled={isSaving} onPress={next} style={({ pressed }) => [styles.button, (pressed || isSaving) && styles.disabled]}>
            {isSaving ? <><ActivityIndicator size="small" color="#fff" /><Text style={styles.buttonText}>Saving…</Text></> : <><Text style={styles.buttonText}>{index === 2 ? 'Get started' : 'Continue'}</Text><Ionicons name="arrow-forward" size={19} color="#fff" /></>}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

function SlideContent({ slide, width }: { slide: Slide; width: number }) {
  return <ScrollView style={{ width }} contentContainerStyle={styles.slide} showsVerticalScrollIndicator={false}>
    <View style={styles.slideInner}>
      <View style={styles.art}>
        {slide.id === 'notice' ? <NoticeArt /> : slide.id === 'details' ? <DetailsArt /> : <PlanArt />}
      </View>
      <Text style={styles.eyebrow}>A LITTLE MORE CLARITY, EVERY DAY</Text>
      <Text accessibilityRole="header" style={styles.title}>{slide.title}</Text>
      <Text style={styles.description}>{slide.description}</Text>
    </View>
  </ScrollView>;
}

function NoticeArt() {
  return <View style={styles.board}>
    <View style={styles.boardTop}><Ionicons name="library-outline" size={23} color="#52664E" /><Text style={styles.boardLabel}>CAMPUS BULLETIN</Text><Text style={styles.boardNumber}>08</Text></View>
    <View style={styles.noticeCard}>
      <View style={styles.cardTop}><Text style={styles.micro}>SAMPLE FACULTY BULLETIN / 08</Text><Ionicons name="bookmark-outline" size={17} color="#52664E" /></View>
      <Text style={styles.noticeTitle}>UNDERGRADUATE{ '\n' }RESEARCH GRANT</Text>
      <View style={styles.rule} />
      <View style={styles.deadlineRow}><View><Text style={styles.micro}>APPLICATIONS CLOSE</Text><Text style={styles.deadline}>28 JUN</Text></View><View style={styles.arrowCircle}><Ionicons name="arrow-up-outline" size={20} color="#52664E" /></View></View>
    </View>
    <View style={styles.boardFoot}><Text style={styles.micro}>NOTICES THAT MOVE YOU FORWARD</Text><Text style={styles.micro}>✳</Text></View>
  </View>;
}

function DetailsArt() {
  return <View style={styles.paper}>
    <View style={styles.cardTop}><View style={styles.iconBox}><Ionicons name="document-text-outline" size={22} color="#52664E" /></View><Text style={styles.micro}>CAMPUS ANNOUNCEMENT</Text></View>
    <View style={styles.rule} />
    <Text style={styles.paperText}>Applications are open to all enrolled students. Submit your form and transcript before the closing date.</Text>
    <View style={styles.highlight}><Ionicons name="calendar-outline" size={19} color="#52664E" /><Text style={styles.highlightText}>Deadline: Friday at 5 PM</Text></View>
    <View style={styles.tip}><Ionicons name="sparkles-outline" size={18} color="#52664E" /><Text style={styles.tipText}>The key detail is easy to spot and review.</Text></View>
  </View>;
}

function PlanArt() {
  return <View style={styles.paper}>
    <View style={styles.cardTop}><View><Text style={styles.micro}>YOUR NEXT STEPS</Text><Text style={styles.planTitle}>A plan for what’s next.</Text></View><Ionicons name="checkmark-circle-outline" size={28} color="#52664E" /></View>
    <View style={styles.rule} />
    {['Gather your transcript', 'Complete the application', 'Submit before Friday, 5 PM'].map((item, i) => <View style={styles.planRow} key={item}><Text style={styles.planNumber}>0{i + 1}</Text><Text style={styles.planText}>{item}</Text><Ionicons name="ellipse-outline" size={18} color="#A9B3A3" /></View>)}
    <View style={styles.registration}><Text style={styles.micro}>REGISTRATION</Text><Text style={styles.registrationText}>research.example.edu</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F5EF' }, shell: { flex: 1 },
  header: { height: 66, paddingHorizontal: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brand: { color: '#252821', fontSize: 11, fontWeight: '800', letterSpacing: 1.3, flexShrink: 1 }, skip: { color: '#52664E', fontSize: 14, fontWeight: '700' },
  slide: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 25, paddingVertical: 20 }, slideInner: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  art: { width: '100%', minHeight: 280, justifyContent: 'center', marginBottom: 31 },
  eyebrow: { color: '#65735E', fontSize: 10, fontWeight: '800', letterSpacing: 1.25, marginBottom: 12 },
  title: { color: '#252821', fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.1, maxWidth: 390 },
  description: { color: '#5F6259', fontSize: 16, lineHeight: 25, marginTop: 14, maxWidth: 390 },
  board: { backgroundColor: '#DEE5D8', borderRadius: 6, padding: 19, transform: [{ rotate: '-1deg' }] },
  boardTop: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 15 }, boardLabel: { color: '#52664E', fontSize: 10, fontWeight: '800', letterSpacing: 1.1, flex: 1 }, boardNumber: { color: '#52664E', fontSize: 12, fontWeight: '700' },
  noticeCard: { backgroundColor: '#FFFEFA', padding: 20, borderRadius: 3, borderWidth: 1, borderColor: '#D4DBCF' }, cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  micro: { color: '#697364', fontSize: 9, lineHeight: 14, fontWeight: '800', letterSpacing: 1 }, noticeTitle: { color: '#252821', fontSize: 20, lineHeight: 25, fontWeight: '800', letterSpacing: -0.5, marginTop: 21 },
  rule: { height: 1, backgroundColor: '#E4E7DE', marginVertical: 17 }, deadlineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, deadline: { color: '#52664E', fontSize: 25, fontWeight: '800', marginTop: 3 }, arrowCircle: { width: 37, height: 37, borderRadius: 19, borderWidth: 1, borderColor: '#A5B49F', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }] }, boardFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  paper: { backgroundColor: '#FFFEFA', borderWidth: 1, borderColor: '#E0E4D9', borderRadius: 6, padding: 22 }, iconBox: { width: 42, height: 42, backgroundColor: '#EAF0E6', borderRadius: 4, alignItems: 'center', justifyContent: 'center' }, paperText: { color: '#454A41', fontSize: 15, lineHeight: 24 },
  highlight: { backgroundColor: '#E5EDDD', padding: 13, marginTop: 17, flexDirection: 'row', alignItems: 'center', gap: 9 }, highlightText: { color: '#354A30', fontSize: 14, fontWeight: '700', flexShrink: 1 }, tip: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 21 }, tipText: { color: '#5F6259', fontSize: 12, lineHeight: 18, flex: 1 },
  planTitle: { color: '#252821', fontSize: 19, fontWeight: '700', marginTop: 6 }, planRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#EEF0EA' }, planNumber: { color: '#788873', fontSize: 11, fontWeight: '800' }, planText: { color: '#343A31', fontSize: 14, fontWeight: '600', flex: 1 }, registration: { backgroundColor: '#EFF3EB', marginTop: 18, padding: 13 }, registrationText: { color: '#354A30', fontSize: 14, fontWeight: '700', marginTop: 4 },
  footer: { width: '100%', maxWidth: 490, alignSelf: 'center', paddingHorizontal: 25, paddingTop: 10, paddingBottom: 20, gap: 13 }, progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, progressLabel: { color: '#747A6E', fontSize: 9, fontWeight: '800', letterSpacing: 1 }, page: { color: '#52664E', fontSize: 13, fontWeight: '700' }, track: { height: 3, backgroundColor: '#DFE4DA', borderRadius: 2, overflow: 'hidden' }, progress: { height: '100%', backgroundColor: '#52664E' },
  button: { minHeight: 56, backgroundColor: '#52664E', borderRadius: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 4 }, buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' }, disabled: { opacity: 0.65 }, error: { color: '#9C302B', fontSize: 13, lineHeight: 19 },
});

