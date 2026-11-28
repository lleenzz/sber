import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  addDays,
  toLocalDateKey,
  useChats,
} from '../../src/context/ChatsContext';
import { useRole } from '../../src/context/RoleContext';
import { SUBJECT_META, SUBJECT_ORDER, colors, radii, spacing } from '../../src/theme/tokens';
import type { SubjectId } from '../../src/types/chat';

const WEEKS_COUNT = 14;
const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MONTHS_SHORT = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];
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
  if (count <= 0) return '#EBEEE8';
  if (count <= 2) return '#CBE0CB';
  if (count <= 4) return '#8FBE95';
  if (count <= 6) return '#589265';
  return '#225B43';
}

interface HeatmapCell {
  key: string;
  count: number;
  isFuture: boolean;
  isToday: boolean;
}

export default function ProgressScreen() {
  const router = useRouter();
  const { activityByDate, stats } = useChats();
  const { switchToTeacher } = useRole();
  const todayKey = toLocalDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const activeDaysCount = useMemo(
    () => Object.values(activityByDate).filter(v => v > 0).length,
    [activityByDate],
  );

  const { heatmapWeeks, monthHeaders } = useMemo(() => {
    const today = new Date();
    const todayMidnight = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    const todayWeekdayIdx = (todayMidnight.getDay() + 6) % 7;
    const startMonday = addDays(
      todayMidnight,
      -(todayWeekdayIdx + (WEEKS_COUNT - 1) * 7),
    );

    const weeks: HeatmapCell[][] = [];
    const headers: string[] = [];
    let lastMonth = -1;

    for (let w = 0; w < WEEKS_COUNT; w++) {
      const col: HeatmapCell[] = [];
      const colDate = addDays(startMonday, w * 7);
      const colMonth = colDate.getMonth();
      if (colMonth !== lastMonth) {
        headers.push(MONTHS_SHORT[colMonth]);
        lastMonth = colMonth;
      } else {
        headers.push('');
      }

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
    return { heatmapWeeks: weeks, monthHeaders: headers };
  }, [activityByDate, todayKey]);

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

    const maxVal = Math.max(4, ...items.map(item => item.count));
    return { items, maxVal };
  }, [activityByDate, todayKey]);

  const selectedCount = activityByDate[selectedDateKey] ?? 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Твой прогресс</Text>
          <Text style={styles.screenSubtitle}>
            Сравнивай себя с собой, а не с другими.
          </Text>
        </View>

        {/* 3 White Metric Cards */}
        <View style={styles.metricsRow}>
          <View style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: colors.mintBg }]}>
              <Ionicons name="footsteps-outline" size={16} color={colors.mintText} />
            </View>
            <Text style={styles.metricValue}>{stats.totalStepsCompleted}</Text>
            <Text style={styles.metricLabel}>Шагов</Text>
          </View>

          <View style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: colors.blueBg }]}>
              <Ionicons name="calendar-outline" size={16} color={colors.blueText} />
            </View>
            <Text style={styles.metricValue}>{activeDaysCount}</Text>
            <Text style={styles.metricLabel}>Активных дней</Text>
          </View>

          <View style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: colors.lavenderBg }]}>
              <Ionicons name="flame-outline" size={16} color={colors.lavenderText} />
            </View>
            <Text style={styles.metricValue}>{stats.streakDays}</Text>
            <Text style={styles.metricLabel}>Серия</Text>
          </View>
        </View>

        {/* Activity Calendar Heatmap */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Ionicons name="calendar-outline" size={17} color={colors.primary} />
              <Text style={styles.cardTitle}>Календарь активности</Text>
            </View>
            <Text style={styles.cardHint}>{WEEKS_COUNT} недель</Text>
          </View>

          {/* Month labels */}
          <View style={styles.monthsRow}>
            <View style={styles.monthSpacer} />
            <View style={styles.monthsCells}>
              {monthHeaders.map((label, idx) => (
                <View key={idx} style={styles.monthCol}>
                  {label ? (
                    <Text style={styles.monthLabel} numberOfLines={1}>
                      {label}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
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
              <Text style={styles.legendLabel}>Меньше</Text>
              {[0, 1, 3, 5, 7].map(val => (
                <View
                  key={val}
                  style={[
                    styles.legendDot,
                    { backgroundColor: getHeatColor(val) },
                  ]}
                />
              ))}
              <Text style={styles.legendLabel}>Больше</Text>
            </View>
          </View>
        </View>

        {/* Weekly Bar Chart */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Ionicons name="bar-chart-outline" size={17} color={colors.primary} />
              <Text style={styles.cardTitle}>Активность за неделю</Text>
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
                  ? colors.chartBar
                  : colors.progressTrack;

              return (
                <View key={bar.key} style={styles.barCol}>
                  <Text
                    style={[
                      styles.barCount,
                      bar.isToday && { color: colors.primary },
                      bar.isFuture && { opacity: 0.35 },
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
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Паспорт понимания</Text>

          <View style={styles.passportList}>
            {SUBJECT_ORDER.map(subjectId => {
              const meta = SUBJECT_META[subjectId];
              const subjectStats = stats.bySubject[subjectId];

              return (
                <View key={subjectId} style={styles.passportItem}>
                  <View style={styles.passportTopRow}>
                    <View
                      style={[
                        styles.passportIconBox,
                        { backgroundColor: meta.muted },
                      ]}
                    >
                      <Ionicons
                        name={
                          meta.icon as React.ComponentProps<
                            typeof Ionicons
                          >['name']
                        }
                        size={17}
                        color={meta.accent}
                      />
                    </View>

                    <View style={styles.passportInfoCol}>
                      <Text style={styles.passportTitle}>{meta.label}</Text>
                      <Text style={styles.passportSub}>
                        Решено: {subjectStats.completedTasks} · Чатов:{' '}
                        {subjectStats.activeChats}
                      </Text>
                    </View>

                    <View style={styles.passportRightCol}>
                      <Text
                        style={[styles.passportPercent, { color: meta.accent }]}
                      >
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
                          backgroundColor: colors.progressFill,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Workspace Role Switch Card */}
        <View style={styles.card}>
          <View style={styles.workspaceHeader}>
            <View style={[styles.workspaceIcon, { backgroundColor: colors.mintBg }]}>
              <Ionicons name="easel-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.workspaceInfo}>
              <Text style={styles.workspaceEyebrow}>РАБОЧЕЕ ПРОСТРАНСТВО</Text>
              <Text style={styles.cardTitle}>Переключить роль</Text>
            </View>
          </View>
          <Text style={styles.workspaceDesc}>
            Откройте мастерскую преподавателя «СоЗнание»: конструктор занятий,
            личный календарь и методического помощника Крократа.
          </Text>
          <Pressable
            onPress={() => {
              switchToTeacher();
              router.replace('/teacher');
            }}
            style={({ pressed }) => [
              styles.switchRoleBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.switchRoleBtnText}>Я преподаватель →</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => router.push('/welcome')}
          style={({ pressed }) => [
            styles.welcomePreviewBtn,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="sparkles-outline"
            size={16}
            color={colors.brandPurple}
          />
          <Text style={styles.welcomePreviewText}>
            Показать приветственный экран
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.textMuted}
          />
        </Pressable>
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
    fontSize: 28,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.7,
  },
  screenSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  metricIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitleGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cardHint: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  monthsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  monthSpacer: {
    width: 18,
  },
  monthsCells: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  monthCol: {
    flex: 1,
    overflow: 'visible',
  },
  monthLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textMuted,
    width: 28,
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
    borderColor: colors.textSecondary,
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
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  selectedDatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  selectedDateText: {
    flexShrink: 1,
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
    backgroundColor: colors.progressTrack,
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
  passportList: {
    gap: spacing.lg,
  },
  passportItem: {
    gap: spacing.sm,
  },
  passportTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  passportIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passportInfoCol: {
    flex: 1,
    minWidth: 0,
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
    fontSize: 15,
    fontWeight: '800',
  },
  passportSteps: {
    fontSize: 11,
    color: colors.textMuted,
  },
  passportTrack: {
    height: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
  },
  passportFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  workspaceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  workspaceIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workspaceInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  workspaceEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textEyebrow,
    letterSpacing: 0.8,
  },
  workspaceDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  switchRoleBtn: {
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRoleBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  welcomePreviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  welcomePreviewText: {
    flex: 1,
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.brandPurpleDark,
  },
  pressed: {
    opacity: 0.78,
  },
});
