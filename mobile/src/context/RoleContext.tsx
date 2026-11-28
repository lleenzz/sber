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

interface RoleContextValue {
  role: UserRole;
  isRoleLoaded: boolean;
  setRole: (next: UserRole) => void;
  switchToTeacher: () => void;
  switchToStudent: () => void;
}

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>('student');
  const [isRoleLoaded, setIsRoleLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(ROLE_STORAGE_KEY)
      .then(raw => {
        if (!mounted) return;
        if (raw === 'teacher' || raw === 'student') {
          setRoleState(raw);
        }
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

  const value = useMemo<RoleContextValue>(
    () => ({
      role,
      isRoleLoaded,
      setRole,
      switchToTeacher,
      switchToStudent,
    }),
    [isRoleLoaded, role, setRole, switchToStudent, switchToTeacher],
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
