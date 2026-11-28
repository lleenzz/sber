import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { UserRole } from '../types/teacher';

const ROLE_STORAGE_KEY = '@eureka/user_role_v1';
export const ONBOARDING_SEEN_KEY = '@soznanie/onboarding_seen_v1';

interface RoleContextValue {
  role: UserRole;
  isRoleLoaded: boolean;
  hasSeenOnboarding: boolean;
  setRole: (next: UserRole) => void;
  switchToTeacher: () => void;
  switchToStudent: () => void;
  completeOnboarding: (chosenRole: UserRole) => Promise<void>;
}

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>('student');
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(false);
  const [isRoleLoaded, setIsRoleLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      AsyncStorage.getItem(ROLE_STORAGE_KEY),
      AsyncStorage.getItem(ONBOARDING_SEEN_KEY),
    ])
      .then(([rawRole, rawSeen]) => {
        if (!mounted) return;
        if (rawRole === 'teacher' || rawRole === 'student') {
          setRoleState(rawRole);
        }
        setHasSeenOnboarding(rawSeen === 'true');
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setIsRoleLoaded(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const setRole = useCallback((next: UserRole) => {
    setRoleState(next);
    AsyncStorage.setItem(ROLE_STORAGE_KEY, next).catch(() => {});
  }, []);

  const switchToTeacher = useCallback(() => {
    setRole('teacher');
  }, [setRole]);

  const switchToStudent = useCallback(() => {
    setRole('student');
  }, [setRole]);

  const completeOnboarding = useCallback(async (chosenRole: UserRole) => {
    setRoleState(chosenRole);
    setHasSeenOnboarding(true);
    try {
      await Promise.all([
        AsyncStorage.setItem(ROLE_STORAGE_KEY, chosenRole),
        AsyncStorage.setItem(ONBOARDING_SEEN_KEY, 'true'),
      ]);
    } catch {
      // Non-fatal: in-memory state already updated
    }
  }, []);

  const value = useMemo<RoleContextValue>(
    () => ({
      role,
      isRoleLoaded,
      hasSeenOnboarding,
      setRole,
      switchToTeacher,
      switchToStudent,
      completeOnboarding,
    }),
    [
      completeOnboarding,
      hasSeenOnboarding,
      isRoleLoaded,
      role,
      setRole,
      switchToStudent,
      switchToTeacher,
    ],
  );

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error('useRole must be used within RoleProvider');
  }
  return ctx;
}
