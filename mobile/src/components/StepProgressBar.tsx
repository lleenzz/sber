import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import type { DifficultyLevel } from '../types/chat';

interface StepProgressBarProps {
  currentStep: number;
  totalSteps: number;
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
    color: colors.cs,
    bg: colors.csMuted,
  },
  medium: {
    label: 'Базовый',
    color: colors.textSecondary,
    bg: colors.elevated,
  },
  hard: {
    label: 'Углубляемся',
    color: colors.math,
    bg: colors.mathMuted,
  },
};

export function StepProgressBar({
  currentStep,
  totalSteps,
  difficulty,
  accentColor,
  isCompleted = false,
  compact = false,
}: StepProgressBarProps) {
  const diff = DIFFICULTY_CONFIG[difficulty];
  const stepText = isCompleted
    ? 'Решено'
    : currentStep === 0
      ? 'Ожидаем задачу'
      : `Шаг ${currentStep} из ${totalSteps}`;

  const segments = (
    <View style={[styles.barsRow, compact && styles.barsRowCompact]}>
      {Array.from({ length: totalSteps }).map((_, index) => {
        const stepNumber = index + 1;
        const active = isCompleted || stepNumber <= currentStep;
        const isCurrent = !isCompleted && stepNumber === currentStep;
        return (
          <View
            key={stepNumber}
            style={[
              styles.segment,
              compact && styles.segmentCompact,
              {
                backgroundColor: active
                  ? isCompleted
                    ? colors.success
                    : accentColor
                  : colors.elevated,
                borderColor: active
                  ? 'transparent'
                  : colors.borderSubtle,
                opacity: isCurrent ? 1 : active ? 0.9 : 1,
              },
            ]}
          />
        );
      })}
    </View>
  );

  if (compact) {
    return segments;
  }

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={[styles.stepLabel, isCompleted && { color: colors.success }]}>
          {stepText}
        </Text>
        <View style={[styles.pill, { backgroundColor: diff.bg }]}>
          <View style={[styles.pillDot, { backgroundColor: diff.color }]} />
          <Text style={[styles.pillText, { color: diff.color }]}>{diff.label}</Text>
        </View>
      </View>

      {segments}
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
  },
  stepLabel: {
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
    fontWeight: '600',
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
    borderWidth: 1,
  },
  segmentCompact: {
    height: 5,
    borderWidth: 0,
  },
});
