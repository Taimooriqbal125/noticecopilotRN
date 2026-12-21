import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { hasCompletedOnboarding } from '@/features/onboarding/onboarding-storage';

type RouteState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; completed: boolean };

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected storage error occurred.';
}

export default function IndexRoute() {
  const [routeState, setRouteState] = useState<RouteState>({ status: 'loading' });

  const checkOnboarding = () => {
    setRouteState({ status: 'loading' });
    void hasCompletedOnboarding()
      .then((completed) => {
        setRouteState({ status: 'ready', completed });
      })
      .catch((error: unknown) => {
        setRouteState({ status: 'error', message: getErrorMessage(error) });
      });
  };

  useEffect(() => {
    let isMounted = true;

    void hasCompletedOnboarding()
      .then((completed) => {
        if (isMounted) {
          setRouteState({ status: 'ready', completed });
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setRouteState({ status: 'error', message: getErrorMessage(error) });
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  if (routeState.status === 'ready') {
    return <Redirect href={routeState.completed ? '/role-select' : './onboarding'} />;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemedView style={styles.content}>
        {routeState.status === 'loading' ? (
          <ActivityIndicator accessibilityLabel="Loading app" />
        ) : (
          <>
            <ThemedText type="smallBold">Could not load onboarding settings</ThemedText>
            <ThemedText themeColor="textSecondary">{routeState.message}</ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={checkOnboarding}
              style={({ pressed }) => [styles.retry, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={styles.retryText}>
                Try again
              </ThemedText>
            </Pressable>
          </>
        )}
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
  },
  retry: {
    backgroundColor: '#208AEF',
    borderRadius: 16,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  retryText: {
    color: '#ffffff',
  },
  pressed: {
    opacity: 0.75,
  },
});
