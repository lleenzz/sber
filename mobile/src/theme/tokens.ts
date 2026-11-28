import type { SubjectId } from '../types/chat';

export const colors = {
  // Core editorial paper palette («СоЗнание»)
  background: '#F6F7F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#F9FAF7',
  elevated: '#EFF2EC',
  softButton: '#E8EEE4',
  border: '#E4E8DF',
  borderSubtle: '#E4E8DF',
  inputBorder: '#DCE3D8',

  // Brand & mascot tokens (Крократ / «СоЗнание»)
  brandPurple: '#4E426D',
  brandPurpleDark: '#2F264A',
  brandLavender: '#B9A2E8',
  brandLavenderSurface: '#F3EEFF',

  // Typography
  textPrimary: '#20352C',
  textSecondary: '#758278',
  textEyebrow: '#6B816F',
  textMuted: '#89948A',

  // Primary & Hero greens
  primary: '#225B43',
  primaryMuted: '#DCEBDD',
  onPrimary: '#FFFFFF',

  heroBg: '#245C44',
  heroText: '#FFFFFF',
  heroTextMuted: '#C3DFCA',
  heroButtonBg: '#E4EFCE',
  heroButtonText: '#245C44',

  // Progress & charts
  progressFill: '#65966C',
  progressTrack: '#E6EBE3',
  chartBar: '#78A984',

  // Tab bar
  tabActiveBg: '#E1EDDC',
  tabActiveTint: '#225B43',
  tabInactiveTint: '#89948A',

  // Pastel status & subject tokens
  mintBg: '#DCEBDD',
  mintText: '#225B43',

  lavenderBg: '#E8E3F5',
  lavenderText: '#75639A',

  sandBg: '#F6E8CD',
  sandText: '#A67532',
  antiCheatText: '#8A5E1E',

  blueBg: '#DCE9EE',
  blueText: '#4D7D91',

  neutralNodeBg: '#EFF2EC',

  // Subject accents (high-contrast on light paper)
  physics: '#4D7D91',
  physicsMuted: '#DCE9EE',
  math: '#75639A',
  mathMuted: '#E8E3F5',
  cs: '#225B43',
  csMuted: '#DCEBDD',

  // Semantic states
  success: '#225B43',
  successMuted: '#DCEBDD',

  warning: '#A67532',
  warningMuted: '#F6E8CD',

  danger: '#B45309',
  dangerMuted: '#F6E8CD',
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
  md: 12,
  card: 18,
  lg: 18,
  hero: 21,
  xl: 21,
  chip: 24,
  pill: 999,
} as const;

export const SUBJECT_ORDER: SubjectId[] = ['math', 'physics', 'cs'];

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
  math: {
    id: 'math',
    label: 'Математика',
    shortLabel: 'Математика',
    accent: colors.lavenderText,
    muted: colors.lavenderBg,
    icon: 'analytics-outline',
  },
  physics: {
    id: 'physics',
    label: 'Физика',
    shortLabel: 'Физика',
    accent: colors.blueText,
    muted: colors.blueBg,
    icon: 'planet-outline',
  },
  cs: {
    id: 'cs',
    label: 'Информатика',
    shortLabel: 'Инф-ка',
    accent: colors.mintText,
    muted: colors.mintBg,
    icon: 'code-slash-outline',
  },
};
