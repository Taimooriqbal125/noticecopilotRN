import { Redirect, Stack } from 'expo-router';

import { useAppSelector } from '@/store/hooks';

export default function AdminLayout() {
  const role = useAppSelector((state) => state.session.activeRole);

  if (role !== 'admin') {
    return <Redirect href="/role-select" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
