import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { setActiveRole, type AppRole } from '@/features/auth/model/session-slice';
import { useAppDispatch } from '@/store/hooks';

export default function RoleSelectionScreen() {
  const dispatch = useAppDispatch();

  const selectRole = (role: AppRole) => {
    dispatch(setActiveRole(role));
    router.replace(role === 'admin' ? '/admin/dashboard' : '/user/home');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="subtitle">Choose a role</ThemedText>
        <ThemedText themeColor="textSecondary">
          Temporary role selection for building and previewing each app flow.
        </ThemedText>

        <RoleOption
          title="User"
          description="Open the four-tab user experience."
          onPress={() => selectRole('user')}
        />
        <RoleOption
          title="Admin"
          description="Open the admin stack without bottom tabs."
          onPress={() => selectRole('admin')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

type RoleOptionProps = {
  title: string;
  description: string;
  onPress: () => void;
};

function RoleOption({ title, description, onPress }: RoleOptionProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <ThemedView type="backgroundElement" style={styles.option}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {description}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  option: {
    gap: 4,
    padding: 20,
    borderRadius: 16,
  },
});
