import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import type { DifficultyLevel } from '../types/chat';

interface StepProgressBarProps {
  currentStep: number;
  totalSteps: number;
  visibleProgress?: number;
  awaitingTask?: boolean;
  difficulty: DifficultyLevel;
  accentColor: string;
  isCompleted?: boolean;
  compact?: boolean;
}

const DIFFICULTY_CONFIG: Record<
  DifficultyLevel,
  { label: string; color: string; bg: string }
> = {
  easy: {
    label: 'Упрощаем',
    color: colors.mintText,
    bg: colors.mintBg,
  },
  medium: {
    label: 'Базовый',
    color: colors.textSecondary,
    bg: colors.elevated,
  },
  hard: {
    label: 'Углубляемся',
    color: colors.lavenderText,
    bg: colors.lavenderBg,
  },
};

export function StepProgressBar({
  currentStep,
  totalSteps,
  visibleProgress,
  awaitingTask = false,
  difficulty,
  accentColor,
  isCompleted = false,
  compact = false,
}: StepProgressBarProps) {
  const diff = DIFFICULTY_CONFIG[difficulty];
  const hasServerProgress = typeof visibleProgress === 'number';
  const clampedPercent = hasServerProgress
    ? isCompleted
      ? 100
      : Math.max(0, Math.min(100, Math.round(visibleProgress)))
    : 0;

  const stepText = isCompleted
    ? hasServerProgress
      ? 'Решено · 100%'
      : 'Решено'
    : awaitingTask || (!hasServerProgress && currentStep === 0)
      ? 'Ожидаем задачу'
      : hasServerProgress
        ? `Прогресс: ${clampedPercent}%`
        : `Шаг ${currentStep} из ${totalSteps}`;

  const progressTrack = hasServerProgress ? (
    <View
      style={[
        styles.continuousTrack,
        compact && styles.continuousTrackCompact,
      ]}
    >
      <View
        style={[
          styles.continuousFill,
          {
            width: `${clampedPercent}%`,
            backgroundColor: isCompleted ? colors.primary : accentColor,
          },
        ]}
      />
    </View>
  ) : (
    <View style={[styles.barsRow, compact && styles.barsRowCompact]}>
      {Array.from({ length: totalSteps }).map((_, index) => {
        const stepNumber = index + 1;
        const active = isCompleted || stepNumber <= currentStep;
        return (
          <View
            key={stepNumber}
            style={[
              styles.segment,
              compact && styles.segmentCompact,
              {
                backgroundColor: active
                  ? isCompleted
                    ? colors.primary
                    : accentColor
                  : colors.progressTrack,
              },
            ]}
          />
        );
      })}
    </View>
  );

  if (compact) {
    return progressTrack;
  }

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={[styles.stepLabel, isCompleted && { color: colors.primary }]}>
          {stepText}
        </Text>
        <View style={[styles.pill, { backgroundColor: diff.bg }]}>
          <View style={[styles.pillDot, { backgroundColor: diff.color }]} />
          <Text style={[styles.pillText, { color: diff.color }]}>{diff.label}</Text>
        </View>
      </View>

      {progressTrack}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  stepLabel: {
    flex: 1,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  barsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  barsRowCompact: {
    gap: 4,
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: radii.pill,
  },
  segmentCompact: {
    height: 5,
  },
  continuousTrack: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
  },
  continuousTrackCompact: {
    height: 5,
  },
  continuousFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
});
