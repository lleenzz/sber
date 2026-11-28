import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { addDays, toLocalDateKey } from '../../src/context/ChatsContext';
import { useTeacher } from '../../src/context/TeacherContext';
import { colors, radii, spacing } from '../../src/theme/tokens';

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
const TIME_PRESETS = ['09:00', '10:30', '12:00', '14:00', '16:00', '18:00'];

function formatSelectedDayTitle(dateKey: string, todayKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d);
  const weekdayIdx = (date.getDay() + 6) % 7;
  const base = `${d} ${MONTHS_GENITIVE[m - 1]}, ${WEEKDAY_SHORT[weekdayIdx]}`;
  return dateKey === todayKey ? `Сегодня · ${base}` : base;
}

export default function TeacherCalendarScreen() {
  const router = useRouter();
  const {
    scenarios,
    calendarEvents,
    selectScenario,
    addCalendarEvent,
    toggleCalendarEvent,
    deleteCalendarEvent,
  } = useTeacher();

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [timeInput, setTimeInput] = useState('10:30');
  const [pickedScenarioId, setPickedScenarioId] = useState<string | undefined>(
    undefined,
  );

  const weekDays = useMemo(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekdayIdx = (midnight.getDay() + 6) % 7;
    const monday = addDays(midnight, -weekdayIdx + weekOffset * 7);

    return WEEKDAY_SHORT.map((label, idx) => {
      const date = addDays(monday, idx);
      const key = toLocalDateKey(date);
      const hasEvents = calendarEvents.some(ev => ev.dateKey === key);
      return {
        label,
        dayNum: date.getDate(),
        key,
        isToday: key === todayKey,
        hasEvents,
      };
    });
  }, [calendarEvents, todayKey, weekOffset]);

  const dayEvents = useMemo(
    () =>
      calendarEvents
        .filter(ev => ev.dateKey === selectedDateKey)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [calendarEvents, selectedDateKey],
  );

  const openAddModal = () => {
    setTitleInput('');
    setTimeInput('10:30');
    setPickedScenarioId(undefined);
    setAddModalOpen(true);
  };

  const handleConfirmAdd = () => {
    const cleanTitle = titleInput.trim();
    if (!cleanTitle) return;
    addCalendarEvent({
      dateKey: selectedDateKey,
      time: timeInput.trim() || '10:00',
      title: cleanTitle,
      scenarioId: pickedScenarioId,
    });
    setAddModalOpen(false);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Календарь</Text>
          <Text style={styles.screenSubtitle}>
            Личное расписание занятий и консультаций.
          </Text>
        </View>

        {/* Week Strip Card */}
        <View style={styles.card}>
          <View style={styles.weekNavRow}>
            <Pressable
              onPress={() => setWeekOffset(prev => prev - 1)}
              hitSlop={8}
              style={({ pressed }) => [
                styles.weekNavBtn,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Предыдущая неделя"
            >
              <Ionicons
                name="chevron-back"
                size={16}
                color={colors.textPrimary}
              />
            </Pressable>

            <Pressable
              onPress={() => {
                setWeekOffset(0);
                setSelectedDateKey(todayKey);
              }}
              style={styles.todayChip}
            >
              <Text style={styles.todayChipText}>
                {weekOffset === 0 ? 'Текущая неделя' : 'Вернуться к сегодня'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setWeekOffset(prev => prev + 1)}
              hitSlop={8}
              style={({ pressed }) => [
                styles.weekNavBtn,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Следующая неделя"
            >
              <Ionicons
                name="chevron-forward"
                size={16}
                color={colors.textPrimary}
              />
            </Pressable>
          </View>

          <View style={styles.daysRow}>
            {weekDays.map(day => {
              const selected = day.key === selectedDateKey;
              return (
                <Pressable
                  key={day.key}
                  onPress={() => setSelectedDateKey(day.key)}
                  style={[
                    styles.dayCell,
                    selected && styles.dayCellSelected,
                    day.isToday && !selected && styles.dayCellToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayWeekday,
                      selected && styles.dayTextSelected,
                    ]}
                  >
                    {day.label}
                  </Text>
                  <Text
                    style={[styles.dayNum, selected && styles.dayTextSelected]}
                  >
                    {day.dayNum}
                  </Text>
                  <View
                    style={[
                      styles.dayDot,
                      {
                        backgroundColor: day.hasEvents
                          ? selected
                            ? colors.onPrimary
                            : colors.primary
                          : 'transparent',
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Selected Day Agenda */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              {formatSelectedDayTitle(selectedDateKey, todayKey)}
            </Text>
            <Pressable
              onPress={openAddModal}
              style={({ pressed }) => [
                styles.addBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="add" size={16} color={colors.onPrimary} />
              <Text style={styles.addBtnText}>Добавить занятие</Text>
            </Pressable>
          </View>

          {dayEvents.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="calendar-clear-outline"
                size={24}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>На этот день занятий нет</Text>
              <Text style={styles.emptyDesc}>
                Нажмите «+ Добавить занятие», чтобы запланировать урок или
                привязать готовый сценарий.
              </Text>
            </View>
          ) : (
            <View style={styles.eventsList}>
              {dayEvents.map(ev => (
                <View key={ev.id} style={styles.eventCard}>
                  <Pressable
                    onPress={() => toggleCalendarEvent(ev.id)}
                    hitSlop={8}
                    style={[
                      styles.checkBtn,
                      ev.completed && styles.checkBtnDone,
                    ]}
                    accessibilityLabel="Отметить выполнение"
                  >
                    {ev.completed ? (
                      <Ionicons
                        name="checkmark"
                        size={15}
                        color={colors.onPrimary}
                      />
                    ) : null}
                  </Pressable>

                  <View style={styles.eventBody}>
                    <View style={styles.eventTopRow}>
                      <View style={styles.timePill}>
                        <Text style={styles.timePillText}>{ev.time}</Text>
                      </View>
                      {ev.scenarioId ? (
                        <Pressable
                          onPress={() => {
                            selectScenario(ev.scenarioId!);
                            router.push('/teacher/builder');
                          }}
                          style={styles.scenarioLinkPill}
                        >
                          <Text style={styles.scenarioLinkText}>Сценарий →</Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <Text
                      style={[
                        styles.eventTitle,
                        ev.completed && styles.eventTitleDone,
                      ]}
                    >
                      {ev.title}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => deleteCalendarEvent(ev.id)}
                    hitSlop={8}
                    style={styles.deleteBtn}
                    accessibilityLabel="Удалить событие"
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={colors.textMuted}
                    />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Add Lesson Modal */}
      <Modal
        visible={addModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Новое занятие</Text>
              <Pressable onPress={() => setAddModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.modalField}>
              <Text style={styles.fieldLabel}>Выбрать из сценариев</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scenariosChipsRow}
              >
                {scenarios.map(sc => {
                  const selected = pickedScenarioId === sc.id;
                  return (
                    <Pressable
                      key={sc.id}
                      onPress={() => {
                        setPickedScenarioId(sc.id);
                        setTitleInput(sc.title);
                      }}
                      style={[
                        styles.presetChip,
                        selected && styles.presetChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          selected && styles.presetChipTextActive,
                        ]}
                      >
                        {sc.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.modalField}>
              <Text style={styles.fieldLabel}>Название</Text>
              <TextInput
                value={titleInput}
                onChangeText={val => {
                  setTitleInput(val);
                  if (pickedScenarioId) setPickedScenarioId(undefined);
                }}
                placeholder="Например: Семинар по физике"
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
            </View>

            <View style={styles.modalField}>
              <Text style={styles.fieldLabel}>Время</Text>
              <TextInput
                value={timeInput}
                onChangeText={setTimeInput}
                placeholder="10:30"
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
              <View style={styles.timePresetsRow}>
                {TIME_PRESETS.map(t => (
                  <Pressable
                    key={t}
                    onPress={() => setTimeInput(t)}
                    style={[
                      styles.timePresetChip,
                      timeInput === t && styles.timePresetChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timePresetText,
                        timeInput === t && styles.timePresetTextActive,
                      ]}
                    >
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={() => setAddModalOpen(false)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Отмена</Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmAdd}
                disabled={!titleInput.trim()}
                style={[
                  styles.confirmBtn,
                  !titleInput.trim() && styles.confirmBtnDisabled,
                ]}
              >
                <Text style={styles.confirmBtnText}>Сохранить</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  weekNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekNavBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.softButton,
  },
  todayChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  daysRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  dayCellToday: {
    borderColor: colors.primary,
  },
  dayCellSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayWeekday: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  dayNum: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  dayTextSelected: {
    color: colors.onPrimary,
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptyDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  eventsList: {
    gap: spacing.sm,
  },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  checkBtn: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnDone: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  eventBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  eventTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  timePill: {
    backgroundColor: colors.elevated,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  timePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scenarioLinkPill: {
    backgroundColor: colors.mintBg,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  scenarioLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  eventTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  eventTitleDone: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  deleteBtn: {
    padding: spacing.xs,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 53, 44, 0.38)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modalField: {
    gap: spacing.xs,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scenariosChipsRow: {
    gap: spacing.xs,
  },
  presetChip: {
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  presetChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  presetChipTextActive: {
    color: colors.onPrimary,
  },
  modalInput: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 14,
    color: colors.textPrimary,
  },
  timePresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 4,
  },
  timePresetChip: {
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  timePresetChipActive: {
    backgroundColor: colors.mintBg,
    borderColor: colors.primary,
  },
  timePresetText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  timePresetTextActive: {
    color: colors.primary,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  confirmBtn: {
    flex: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  confirmBtnDisabled: {
    backgroundColor: colors.elevated,
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
