import { Redirect, Stack } from 'expo-router';

import { useAppSelector } from '@/store/hooks';

export default function UserLayout() {
  const role = useAppSelector((state) => state.session.activeRole);

  if (role !== 'user') {
    return <Redirect href="/role-select" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
