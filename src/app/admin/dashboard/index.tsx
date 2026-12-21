import { router } from 'expo-router';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { clearActiveRole } from '@/features/auth/model/session-slice';
import { useAppDispatch } from '@/store/hooks';

export default function AdminDashboardScreen() {
  const dispatch = useAppDispatch();

  const switchRole = () => {
    dispatch(clearActiveRole());
    router.replace('/role-select');
  };

  return (
    <PlaceholderScreen
      title="Admin dashboard"
      description="Admin uses a stack-only layout; no bottom tabs are enabled."
      actionLabel="Switch role"
      onAction={switchRole}
    />
  );
}
