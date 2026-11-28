import type { SubjectId } from '../types/chat';

export const colors = {
  background: '#131314',
  surface: '#1E1F20',
  elevated: '#282A2C',
  border: '#3C4043',
  borderSubtle: '#2F3136',

  primary: '#8AB4F8',
  primaryMuted: 'rgba(138, 180, 248, 0.16)',
  onPrimary: '#062E6F',

  physics: '#7DD3FC',
  physicsMuted: 'rgba(125, 211, 252, 0.16)',
  math: '#C4B5FD',
  mathMuted: 'rgba(196, 181, 253, 0.16)',
  cs: '#6EE7B7',
  csMuted: 'rgba(110, 231, 183, 0.16)',

  success: '#81C995',
  successMuted: 'rgba(129, 201, 149, 0.16)',

  warning: '#FDD663',
  warningMuted: 'rgba(253, 214, 99, 0.16)',

  danger: '#F28B82',
  dangerMuted: 'rgba(242, 139, 130, 0.16)',

  textPrimary: '#E3E3E3',
  textSecondary: '#C4C7C5',
  textMuted: '#8E918F',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radii = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const SUBJECT_META: Record<
  SubjectId,
  {
    id: SubjectId;
    label: string;
    shortLabel: string;
    accent: string;
    muted: string;
    icon: string;
  }
> = {
  physics: {
    id: 'physics',
    label: 'Физика',
    shortLabel: 'Физика',
    accent: colors.physics,
    muted: colors.physicsMuted,
    icon: 'planet-outline',
  },
  math: {
    id: 'math',
    label: 'Вышмат',
    shortLabel: 'Вышмат',
    accent: colors.math,
    muted: colors.mathMuted,
    icon: 'analytics-outline',
  },
  cs: {
    id: 'cs',
    label: 'Информатика',
    shortLabel: 'Инф-ка',
    accent: colors.cs,
    muted: colors.csMuted,
    icon: 'code-slash-outline',
  },
};
