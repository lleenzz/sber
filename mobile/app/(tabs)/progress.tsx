import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  addDays,
  toLocalDateKey,
  useChats,
} from '../../src/context/ChatsContext';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';
import type { SubjectId } from '../../src/types/chat';

const WEEKS_COUNT = 14;
const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];
const SUBJECT_ORDER: SubjectId[] = ['physics', 'math', 'cs'];

function pluralizeSteps(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'шаг';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'шага';
  return 'шагов';
}

function formatReadableDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d);
  const weekdayIdx = (date.getDay() + 6) % 7;
  return `${d} ${MONTHS_GENITIVE[m - 1]} ${y} (${WEEKDAY_SHORT[weekdayIdx]})`;
}

function getHeatColor(count: number): string {
  if (count <= 0) return colors.elevated;
  if (count <= 2) return 'rgba(138, 180, 248, 0.36)';
  if (count <= 4) return 'rgba(129, 201, 149, 0.52)';
  if (count <= 6) return 'rgba(129, 201, 149, 0.78)';
  return colors.success;
}

interface HeatmapCell {
  key: string;
  count: number;
  isFuture: boolean;
  isToday: boolean;
}

export default function ProgressScreen() {
  const { activityByDate, stats } = useChats();
  const todayKey = toLocalDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  // Build 14-week grid aligned Monday (row 0) .. Sunday (row 6)
  const heatmapWeeks = useMemo(() => {
    const today = new Date();
    const todayMidnight = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    const todayWeekdayIdx = (todayMidnight.getDay() + 6) % 7; // Mon=0..Sun=6
    const startMonday = addDays(
      todayMidnight,
      -(todayWeekdayIdx + (WEEKS_COUNT - 1) * 7),
    );

    const weeks: HeatmapCell[][] = [];
    for (let w = 0; w < WEEKS_COUNT; w++) {
      const col: HeatmapCell[] = [];
      for (let d = 0; d < 7; d++) {
        const cellDate = addDays(startMonday, w * 7 + d);
        const key = toLocalDateKey(cellDate);
        const isFuture = cellDate.getTime() > todayMidnight.getTime();
        col.push({
          key,
          count: isFuture ? 0 : activityByDate[key] ?? 0,
          isFuture,
          isToday: key === todayKey,
        });
      }
      weeks.push(col);
    }
    return weeks;
  }, [activityByDate, todayKey]);

  // Current week Mon..Sun bar chart data
  const weekBars = useMemo(() => {
    const today = new Date();
    const todayMidnight = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    const todayWeekdayIdx = (todayMidnight.getDay() + 6) % 7;
    const monday = addDays(todayMidnight, -todayWeekdayIdx);

    const items = WEEKDAY_SHORT.map((label, idx) => {
      const d = addDays(monday, idx);
      const key = toLocalDateKey(d);
      const isFuture = d.getTime() > todayMidnight.getTime();
      return {
        label,
        key,
        count: isFuture ? 0 : activityByDate[key] ?? 0,
        isToday: key === todayKey,
        isFuture,
      };
    });

    const maxVal = Math.max(
      4,
      ...items.map(item => item.count),
    );

    return { items, maxVal };
  }, [activityByDate, todayKey]);

  const selectedCount = activityByDate[selectedDateKey] ?? 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Прогресс</Text>
          <Text style={styles.screenSubtitle}>
            Динамика занятий и глубина понимания по дисциплинам
          </Text>
        </View>

        {/* 3 Compact Metric Cards */}
        <View style={styles.metricsRow}>
          <View style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: colors.warningMuted }]}>
              <Ionicons name="flame" size={16} color={colors.warning} />
            </View>
            <Text style={[styles.metricValue, { color: colors.warning }]}>
              {stats.streakDays}
            </Text>
            <Text style={styles.metricLabel}>Серия дней</Text>
          </View>

          <View style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="flash" size={16} color={colors.primary} />
            </View>
            <Text style={[styles.metricValue, { color: colors.primary }]}>
              {stats.todaySteps}
            </Text>
            <Text style={styles.metricLabel}>Шагов сегодня</Text>
          </View>

          <View style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: colors.successMuted }]}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
            </View>
            <Text style={[styles.metricValue, { color: colors.success }]}>
              {stats.solvedTasksCount}
            </Text>
            <Text style={styles.metricLabel}>Решено задач</Text>
          </View>
        </View>

        {/* Activity Heatmap */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Ionicons name="calendar-outline" size={18} color={colors.success} />
              <Text style={styles.cardTitle}>Тепловая карта активности</Text>
            </View>
            <Text style={styles.cardHint}>{WEEKS_COUNT} недель</Text>
          </View>

          <View style={styles.heatmapBody}>
            <View style={styles.weekdayCol}>
              {WEEKDAY_SHORT.map((label, idx) => (
                <View key={label} style={styles.weekdayCell}>
                  <Text style={styles.weekdayLabel}>
                    {idx % 2 === 0 ? label : ''}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.weeksRow}>
              {heatmapWeeks.map((week, wIdx) => (
                <View key={wIdx} style={styles.weekCol}>
                  {week.map(cell => {
                    if (cell.isFuture) {
                      return <View key={cell.key} style={styles.heatCellEmpty} />;
                    }
                    const selected = cell.key === selectedDateKey;
                    return (
                      <Pressable
                        key={cell.key}
                        onPress={() => setSelectedDateKey(cell.key)}
                        style={[
                          styles.heatCell,
                          { backgroundColor: getHeatColor(cell.count) },
                          cell.isToday && !selected && styles.heatCellToday,
                          selected && styles.heatCellSelected,
                        ]}
                        accessibilityLabel={`${cell.key}: ${cell.count}`}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </View>

          <View style={styles.heatmapFooter}>
            <View style={styles.selectedDatePill}>
              <Ionicons name="today-outline" size={14} color={colors.primary} />
              <Text style={styles.selectedDateText} numberOfLines={1}>
                {formatReadableDate(selectedDateKey)}:{' '}
                <Text style={styles.selectedDateCount}>
                  {selectedCount} {pluralizeSteps(selectedCount)}
                </Text>
              </Text>
            </View>

            <View style={styles.legendRow}>
              <Text style={styles.legendLabel}>0</Text>
              {[0, 1, 3, 5, 7].map(val => (
                <View
                  key={val}
                  style={[
                    styles.legendDot,
                    { backgroundColor: getHeatColor(val) },
                  ]}
                />
              ))}
              <Text style={styles.legendLabel}>7+</Text>
            </View>
          </View>
        </View>

        {/* 7-Day Native Bar Chart */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Ionicons name="bar-chart-outline" size={18} color={colors.primary} />
              <Text style={styles.cardTitle}>Активность за 7 дней</Text>
            </View>
            <Text style={styles.cardHint}>Пн–Вс</Text>
          </View>

          <View style={styles.barChartRow}>
            {weekBars.items.map(bar => {
              const heightPct = bar.isFuture
                ? 0
                : Math.round((bar.count / weekBars.maxVal) * 100);
              const barColor = bar.isToday
                ? colors.primary
                : bar.count > 0
                  ? colors.success
                  : colors.elevated;

              return (
                <View key={bar.key} style={styles.barCol}>
                  <Text
                    style={[
                      styles.barCount,
                      bar.isToday && { color: colors.primary },
                      bar.isFuture && { opacity: 0.3 },
                    ]}
                  >
                    {bar.isFuture ? '—' : bar.count}
                  </Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${Math.max(bar.count > 0 ? 12 : 0, heightPct)}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.barDayLabel,
                      bar.isToday && styles.barDayLabelToday,
                    ]}
                  >
                    {bar.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Subject Mastery Passport */}
        <View style={styles.passportSection}>
          <Text style={styles.sectionTitle}>Паспорт понимания по дисциплинам</Text>

          {SUBJECT_ORDER.map(subjectId => {
            const meta = SUBJECT_META[subjectId];
            const subjectStats = stats.bySubject[subjectId];

            return (
              <View key={subjectId} style={styles.passportCard}>
                <View style={styles.passportTopRow}>
                  <View
                    style={[
                      styles.passportIconBox,
                      { backgroundColor: meta.muted },
                    ]}
                  >
                    <Ionicons
                      name={meta.icon as React.ComponentProps<typeof Ionicons>['name']}
                      size={18}
                      color={meta.accent}
                    />
                  </View>

                  <View style={styles.passportInfoCol}>
                    <Text style={styles.passportTitle}>{meta.label}</Text>
                    <Text style={styles.passportSub}>
                      Решено задач: {subjectStats.completedTasks} · Чатов:{' '}
                      {subjectStats.activeChats}
                    </Text>
                  </View>

                  <View style={styles.passportRightCol}>
                    <Text style={[styles.passportPercent, { color: meta.accent }]}>
                      {subjectStats.progressPercent}%
                    </Text>
                    <Text style={styles.passportSteps}>
                      {subjectStats.totalStepsDone}{' '}
                      {pluralizeSteps(subjectStats.totalStepsDone)}
                    </Text>
                  </View>
                </View>

                <View style={styles.passportTrack}>
                  <View
                    style={[
                      styles.passportFill,
                      {
                        width: `${subjectStats.progressPercent}%`,
                        backgroundColor: meta.accent,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  headerBlock: {
    gap: spacing.xs,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  metricIcon: {
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cardHint: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  heatmapBody: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  weekdayCol: {
    gap: 4,
    justifyContent: 'space-between',
  },
  weekdayCell: {
    height: 15,
    justifyContent: 'center',
  },
  weekdayLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textMuted,
    width: 18,
  },
  weeksRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  weekCol: {
    flex: 1,
    gap: 4,
  },
  heatCell: {
    height: 15,
    borderRadius: 4,
  },
  heatCellEmpty: {
    height: 15,
    borderRadius: 4,
    backgroundColor: 'transparent',
  },
  heatCellToday: {
    borderWidth: 1,
    borderColor: colors.textMuted,
  },
  heatCellSelected: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  heatmapFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  selectedDatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  selectedDateText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  selectedDateCount: {
    fontWeight: '700',
    color: colors.textPrimary,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendLabel: {
    fontSize: 10,
    color: colors.textMuted,
  },
  barChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  barCount: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  barTrack: {
    width: '100%',
    maxWidth: 26,
    height: 92,
    borderRadius: radii.pill,
    backgroundColor: colors.elevated,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: radii.pill,
  },
  barDayLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  barDayLabelToday: {
    color: colors.primary,
    fontWeight: '800',
  },
  passportSection: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  passportCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
  },
  passportTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  passportIconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passportInfoCol: {
    flex: 1,
    gap: 2,
  },
  passportTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  passportSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  passportRightCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  passportPercent: {
    fontSize: 16,
    fontWeight: '800',
  },
  passportSteps: {
    fontSize: 11,
    color: colors.textMuted,
  },
  passportTrack: {
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.elevated,
    overflow: 'hidden',
  },
  passportFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
});
