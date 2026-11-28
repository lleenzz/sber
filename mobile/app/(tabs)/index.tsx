import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiSettingsModal } from '../../src/components/ApiSettingsModal';
import { EurekaLogo } from '../../src/components/EurekaLogo';
import { KrokratMascot } from '../../src/components/KrokratMascot';
import {
  applyMathSymbolInsert,
  MathKeyboardBar,
  type MathSymbolKey,
  type TextSelectionRange,
} from '../../src/components/MathKeyboardBar';
import {
  addDays,
  toLocalDateKey,
  useChats,
} from '../../src/context/ChatsContext';
import { getErrorMessage } from '../../src/services/api';
import { SUBJECT_META, SUBJECT_ORDER, colors, radii, spacing } from '../../src/theme/tokens';
import type { MessageAttachment, SubjectId } from '../../src/types/chat';
import {
  pickDocumentFile,
  pickImageFromGallery,
  takePhotoWithCamera,
} from '../../src/utils/attachments';

const SUBJECTS: SubjectId[] = SUBJECT_ORDER;

const WEEKDAYS_UPPER = [
  'ВОСКРЕСЕНЬЕ',
  'ПОНЕДЕЛЬНИК',
  'ВТОРНИК',
  'СРЕДА',
  'ЧЕТВЕРГ',
  'ПЯТНИЦА',
  'СУББОТА',
];

const MONTHS_GEN_UPPER = [
  'ЯНВАРЯ',
  'ФЕВРАЛЯ',
  'МАРТА',
  'АПРЕЛЯ',
  'МАЯ',
  'ИЮНЯ',
  'ИЮЛЯ',
  'АВГУСТА',
  'СЕНТЯБРЯ',
  'ОКТЯБРЯ',
  'НОЯБРЯ',
  'ДЕКАБРЯ',
];

function getTodayEyebrow(): string {
  const now = new Date();
  const weekday = WEEKDAYS_UPPER[now.getDay()];
  const day = now.getDate();
  const month = MONTHS_GEN_UPPER[now.getMonth()];
  return `${weekday}, ${day} ${month}`;
}

function pluralizeDays(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'дня';
  return 'дней';
}

function getCompactHeatColor(count: number): string {
  if (count <= 0) return '#EBEEE8';
  if (count <= 2) return '#CBE0CB';
  if (count <= 4) return '#8FBE95';
  if (count <= 6) return '#589265';
  return '#225B43';
}

export default function HomeTabScreen() {
  const router = useRouter();
  const { sessions, activityByDate, stats, createChat } = useChats();

  const [subject, setSubject] = useState<SubjectId>('math');
  const [taskText, setTaskText] = useState('');
  const [attachment, setAttachment] = useState<MessageAttachment | undefined>(
    undefined,
  );
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<{
    mode: 'task' | 'empty';
    origin: 'hero' | 'card';
  } | null>(null);
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);
  const [mathBarOpen, setMathBarOpen] = useState(false);
  const [controlledSelection, setControlledSelection] = useState<
    TextSelectionRange | undefined
  >(undefined);

  const taskInputRef = useRef<TextInput>(null);
  const selectionRef = useRef<TextSelectionRange>({ start: 0, end: 0 });
  const selectionResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    return () => {
      if (selectionResetTimerRef.current) {
        clearTimeout(selectionResetTimerRef.current);
      }
    };
  }, []);

  const handleSelectMathSymbol = (item: MathSymbolKey) => {
    const { nextText, nextCursor } = applyMathSymbolInsert(
      taskText,
      selectionRef.current,
      item,
    );
    const nextSel = { start: nextCursor, end: nextCursor };
    selectionRef.current = nextSel;
    setTaskText(nextText);
    setControlledSelection(nextSel);

    if (selectionResetTimerRef.current) {
      clearTimeout(selectionResetTimerRef.current);
    }
    selectionResetTimerRef.current = setTimeout(() => {
      setControlledSelection(undefined);
    }, 50);

    taskInputRef.current?.focus();
  };

  const activeSubjectMeta = SUBJECT_META[subject];
  const hasDraftTask = taskText.trim().length > 0 || Boolean(attachment);
  const activeSession = useMemo(
    () => sessions.find(s => !s.isCompleted),
    [sessions],
  );

  const goalRatio = Math.min(1, stats.todaySteps / Math.max(stats.dailyGoal, 1));

  // Compact 10-week heatmap for home preview
  const compactWeeks = useMemo(() => {
    const weeksCount = 10;
    const today = new Date();
    const todayMidnight = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    const todayWeekdayIdx = (todayMidnight.getDay() + 6) % 7;
    const startMonday = addDays(
      todayMidnight,
      -(todayWeekdayIdx + (weeksCount - 1) * 7),
    );
    const todayKey = toLocalDateKey(todayMidnight);

    const weeks: Array<Array<{ key: string; count: number; isFuture: boolean; isToday: boolean }>> = [];
    for (let w = 0; w < weeksCount; w++) {
      const col = [];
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
  }, [activityByDate]);

  const handlePickPhoto = () => {
    if (Platform.OS === 'web') {
      pickImageFromGallery().then(res => {
        if (res) setAttachment(res);
      });
      return;
    }
    Alert.alert('Прикрепить фото', 'Выбери источник изображения', [
      {
        text: 'Камера',
        onPress: async () => {
          const photo = await takePhotoWithCamera();
          if (photo) setAttachment(photo);
        },
      },
      {
        text: 'Галерея',
        onPress: async () => {
          const img = await pickImageFromGallery();
          if (img) setAttachment(img);
        },
      },
      { text: 'Отмена', style: 'cancel' },
    ]);
  };

  const handlePickFile = async () => {
    setCreateError(null);
    setLastFailedAction(null);
    try {
      const file = await pickDocumentFile();
      if (file) setAttachment(file);
    } catch (error) {
      setCreateError(getErrorMessage(error));
    }
  };

  const handleStartWithTask = async () => {
    if (!hasDraftTask || isCreating) return;
    setCreateError(null);
    setLastFailedAction(null);
    setIsCreating(true);
    try {
      const session = await createChat({
        subject,
        module: 'custom',
        initialTaskText: taskText.trim(),
        initialAttachment: attachment,
      });
      setTaskText('');
      setAttachment(undefined);
      router.push(`/chat/${session.id}`);
    } catch (error) {
      setLastFailedAction({ mode: 'task', origin: 'card' });
      setCreateError(getErrorMessage(error));
    } finally {
      setIsCreating(false);
    }
  };

  const handleStartEmpty = async (origin: 'hero' | 'card' = 'card') => {
    if (isCreating) return;
    setCreateError(null);
    setLastFailedAction(null);
    setIsCreating(true);
    try {
      const session = await createChat({ subject, module: 'custom' });
      router.push(`/chat/${session.id}`);
    } catch (error) {
      setLastFailedAction({ mode: 'empty', origin });
      setCreateError(getErrorMessage(error));
    } finally {
      setIsCreating(false);
    }
  };

  const handleRetryCreate = () => {
    if (isCreating || !lastFailedAction) return;
    if (lastFailedAction.mode === 'task') {
      void handleStartWithTask();
      return;
    }
    void handleStartEmpty(lastFailedAction.origin);
  };

  const renderCreateErrorBanner = () => (
    <View style={styles.createErrorBanner}>
      <View style={styles.createErrorHeader}>
        <Ionicons
          name="cloud-offline-outline"
          size={16}
          color={colors.danger}
        />
        <Text style={styles.createErrorText}>{createError}</Text>
        <Pressable
          onPress={() => {
            setCreateError(null);
            setLastFailedAction(null);
          }}
          hitSlop={8}
          accessibilityLabel="Скрыть ошибку"
        >
          <Ionicons
            name="close"
            size={16}
            color={colors.textSecondary}
          />
        </Pressable>
      </View>
      <View style={styles.createErrorActions}>
        <Pressable
          onPress={handleRetryCreate}
          disabled={isCreating}
          style={({ pressed }) => [
            styles.retryBtn,
            isCreating && styles.retryBtnDisabled,
            pressed && !isCreating && styles.pressed,
          ]}
        >
          <Ionicons name="refresh" size={14} color={colors.onPrimary} />
          <Text style={styles.retryBtnText}>Повторить</Text>
        </Pressable>
      </View>
    </View>
  );

  const activeMeta = activeSession ? SUBJECT_META[activeSession.subject] : null;
  const activePercent = activeSession
    ? typeof activeSession.visibleProgress === 'number'
      ? Math.max(0, Math.min(100, Math.round(activeSession.visibleProgress)))
      : Math.round(
          Math.min(
            1,
            activeSession.currentStep / Math.max(activeSession.totalSteps, 1),
          ) * 100,
        )
    : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Brand Row */}
        <View style={styles.topBar}>
          <Pressable
            onLongPress={() => setApiSettingsOpen(true)}
            delayLongPress={600}
            hitSlop={8}
            accessibilityLabel="СоЗнание"
            style={({ pressed }) => pressed && styles.pressed}
          >
            <EurekaLogo />
          </Pressable>
          <Pressable
            onPress={() => router.push('/(tabs)/progress')}
            hitSlop={8}
            accessibilityLabel="Профиль и прогресс"
            style={({ pressed }) => [
              styles.avatarBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="person-outline" size={18} color={colors.primary} />
          </Pressable>
        </View>

        {/* Editorial Headline + Krokrat greeting */}
        <View style={styles.editorialHeader}>
          <View style={styles.editorialTextCol}>
            <Text style={styles.eyebrow}>{getTodayEyebrow()}</Text>
            <Text style={styles.heroHeadline}>
              Время понять<Text style={styles.headlineDot}>.</Text>
            </Text>
            <Text style={styles.heroSubline}>
              Маленькие шаги. Большие открытия.
            </Text>
          </View>
          <KrokratMascot variant="wave" size="card" />
        </View>

        {/* Hero Card (#245C44) */}
        <View style={styles.heroCard}>
          {activeSession && activeMeta ? (
            <>
              <View style={styles.heroCardTop}>
                <Text style={styles.heroCardEyebrow}>АКТИВНЫЙ РАЗБОР</Text>
                <View style={styles.heroSubjectPill}>
                  <Text style={styles.heroSubjectText}>{activeMeta.label}</Text>
                </View>
              </View>

              <Text style={styles.heroCardTitle} numberOfLines={2}>
                {activeSession.title}
              </Text>

              <View style={styles.heroProgressBlock}>
                <View style={styles.heroProgressRow}>
                  <Text style={styles.heroProgressLabel}>
                    {activeSession.awaitingTask || activeSession.currentStep === 0
                      ? 'Ожидает условие задачи'
                      : typeof activeSession.visibleProgress === 'number'
                        ? 'Прогресс разбора'
                        : `Шаг ${activeSession.currentStep} из ${activeSession.totalSteps}`}
                  </Text>
                  <Text style={styles.heroProgressPct}>{activePercent}%</Text>
                </View>
                <View style={styles.heroTrack}>
                  <View
                    style={[
                      styles.heroFill,
                      {
                        width: `${Math.max(
                          activePercent,
                          activeSession.awaitingTask ||
                            activeSession.currentStep === 0
                            ? 8
                            : 12,
                        )}%`,
                      },
                    ]}
                  />
                </View>
              </View>

              <Pressable
                onPress={() => router.push(`/chat/${activeSession.id}`)}
                style={({ pressed }) => [
                  styles.heroBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.heroBtnText}>Продолжить занятие</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.heroButtonText}
                />
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.heroCardEyebrow}>НАЧНИ С ВОПРОСА</Text>
              <Text style={styles.heroCardTitle}>
                Разбери первую задачу шаг за шагом
              </Text>
              <Text style={styles.heroCardDesc}>
                Без готовых ответов и сухих формул — только точные наводящие
                вопросы, которые ведут к пониманию.
              </Text>
              <Pressable
                onPress={() => handleStartEmpty('hero')}
                disabled={isCreating}
                style={({ pressed }) => [
                  styles.heroBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.heroBtnText}>Начать первый разбор</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.heroButtonText}
                />
              </Pressable>
              {createError && lastFailedAction?.origin === 'hero'
                ? renderCreateErrorBanner()
                : null}
            </>
          )}
        </View>

        {/* Quick Task Breakdown Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Разобрать свою задачу</Text>
            <Pressable
              onPress={() => setMathBarOpen(prev => !prev)}
              {...(Platform.OS === 'web'
                ? ({
                    onMouseDown: (e: { preventDefault: () => void }) =>
                      e.preventDefault(),
                  } as Record<string, unknown>)
                : {})}
              style={({ pressed }) => [
                styles.fxToggleBtn,
                mathBarOpen && styles.fxToggleBtnActive,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Панель математических символов"
            >
              <Text
                style={[
                  styles.fxToggleBadge,
                  mathBarOpen && styles.fxToggleBadgeActive,
                ]}
              >
                fx
              </Text>
              <Text
                style={[
                  styles.fxToggleLabel,
                  mathBarOpen && styles.fxToggleLabelActive,
                ]}
              >
                Символы
              </Text>
            </Pressable>
          </View>

          <View style={styles.subjectsRow}>
            {SUBJECTS.map(id => {
              const meta = SUBJECT_META[id];
              const selected = subject === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setSubject(id)}
                  style={[
                    styles.subjectChip,
                    selected && styles.subjectChipActive,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.subjectChipText,
                      selected && styles.subjectChipTextActive,
                    ]}
                  >
                    {meta.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {mathBarOpen ? (
            <View style={styles.cardMathBarWrap}>
              <MathKeyboardBar
                visible={mathBarOpen}
                onSelectSymbol={handleSelectMathSymbol}
              />
            </View>
          ) : null}

          <TextInput
            ref={taskInputRef}
            value={taskText}
            onChangeText={next => {
              setTaskText(next);
              if (next.length === 0) {
                selectionRef.current = { start: 0, end: 0 };
              }
            }}
            onSelectionChange={e => {
              selectionRef.current = e.nativeEvent.selection;
            }}
            selection={controlledSelection}
            placeholder={`Введи условие задачи по предмету «${activeSubjectMeta.label}»...`}
            placeholderTextColor={colors.textMuted}
            multiline
            textAlignVertical="top"
            style={styles.taskInput}
          />

          {attachment ? (
            <View style={styles.attachmentPreview}>
              {attachment.type === 'image' ? (
                <Image
                  source={{ uri: attachment.uri }}
                  style={styles.previewThumb}
                />
              ) : (
                <Ionicons
                  name="document-text-outline"
                  size={18}
                  color={colors.primary}
                />
              )}
              <Text style={styles.previewName} numberOfLines={1}>
                {attachment.name ?? 'Вложение'}
              </Text>
              <Pressable onPress={() => setAttachment(undefined)} hitSlop={8}>
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.attachRow}>
            <Pressable
              onPress={handlePickPhoto}
              style={({ pressed }) => [
                styles.attachBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="camera-outline" size={16} color={colors.blueText} />
              <Text style={styles.attachBtnText}>Фото</Text>
            </Pressable>

            <Pressable
              onPress={handlePickFile}
              style={({ pressed }) => [
                styles.attachBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="document-attach-outline"
                size={16}
                color={colors.lavenderText}
              />
              <Text style={styles.attachBtnText}>Файл PDF или DOCX</Text>
            </Pressable>
          </View>

          <View style={styles.actionsRow}>
            <Pressable
              onPress={handleStartWithTask}
              disabled={!hasDraftTask || isCreating}
              style={({ pressed }) => [
                styles.primaryBtn,
                !hasDraftTask && styles.primaryBtnDisabled,
                pressed && hasDraftTask && styles.pressed,
              ]}
            >
              {isCreating ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text
                  style={[
                    styles.primaryBtnText,
                    !hasDraftTask && styles.primaryBtnTextDisabled,
                  ]}
                >
                  Начать разбор
                </Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => handleStartEmpty('card')}
              disabled={isCreating}
              style={({ pressed }) => [
                styles.softBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.softBtnText}>Пустой чат</Text>
            </Pressable>
          </View>

          {createError && lastFailedAction?.origin !== 'hero'
            ? renderCreateErrorBanner()
            : null}
        </View>

        {/* Today's Focus Section */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionHeading}>Твой фокус сегодня</Text>

          <View style={styles.focusRow}>
            <View style={styles.focusCard}>
              <View style={[styles.focusIconBox, { backgroundColor: colors.mintBg }]}>
                <Ionicons name="footsteps-outline" size={18} color={colors.mintText} />
              </View>
              <Text style={styles.focusValue}>
                {stats.todaySteps}
                <Text style={styles.focusGoal}> / {stats.dailyGoal}</Text>
              </Text>
              <Text style={styles.focusLabel}>Шагов сегодня</Text>
              <View style={styles.focusTrack}>
                <View
                  style={[
                    styles.focusFill,
                    { width: `${Math.round(goalRatio * 100)}%` },
                  ]}
                />
              </View>
            </View>

            <View style={styles.focusCard}>
              <View style={[styles.focusIconBox, { backgroundColor: colors.lavenderBg }]}>
                <Ionicons name="flame-outline" size={18} color={colors.lavenderText} />
              </View>
              <Text style={styles.focusValue}>{stats.streakDays}</Text>
              <Text style={styles.focusLabel}>
                {pluralizeDays(stats.streakDays)} подряд
              </Text>
              <Text style={styles.focusHint}>Ритм без перегрузки</Text>
            </View>
          </View>
        </View>

        {/* Study Activity Compact Heatmap */}
        <View style={styles.card}>
          <View style={styles.activityHeader}>
            <Text style={styles.cardTitle}>Учебная активность</Text>
            <Pressable
              onPress={() => router.push('/(tabs)/progress')}
              hitSlop={8}
              style={({ pressed }) => [
                styles.detailsLink,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.detailsLinkText}>Подробнее →</Text>
            </Pressable>
          </View>

          <View style={styles.compactGrid}>
            {compactWeeks.map((week, wIdx) => (
              <View key={wIdx} style={styles.compactCol}>
                {week.map(cell => (
                  <View
                    key={cell.key}
                    style={[
                      styles.compactCell,
                      {
                        backgroundColor: cell.isFuture
                          ? 'transparent'
                          : getCompactHeatColor(cell.count),
                      },
                      cell.isToday && styles.compactCellToday,
                    ]}
                  />
                ))}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <ApiSettingsModal
        visible={apiSettingsOpen}
        onClose={() => setApiSettingsOpen(false)}
      />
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.softButton,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorialHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  editorialTextCol: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textEyebrow,
    letterSpacing: 0.9,
  },
  heroHeadline: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -1,
    lineHeight: 36,
    flexShrink: 1,
  },
  headlineDot: {
    color: colors.progressFill,
  },
  heroSubline: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
    flexShrink: 1,
  },
  heroCard: {
    backgroundColor: colors.heroBg,
    borderRadius: radii.hero,
    padding: spacing.xl,
    gap: spacing.md,
  },
  heroCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroCardEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.heroTextMuted,
    letterSpacing: 0.9,
    flexShrink: 1,
  },
  heroSubjectPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  heroSubjectText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.heroText,
  },
  heroCardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.heroText,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  heroCardDesc: {
    fontSize: 14,
    color: colors.heroTextMuted,
    lineHeight: 20,
  },
  heroProgressBlock: {
    gap: spacing.xs,
  },
  heroProgressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heroProgressLabel: {
    flex: 1,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.heroTextMuted,
  },
  heroProgressPct: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.heroText,
  },
  heroTrack: {
    height: 7,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
  },
  heroFill: {
    height: '100%',
    borderRadius: radii.pill,
    backgroundColor: colors.heroButtonBg,
  },
  heroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.heroButtonBg,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  heroBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.heroButtonText,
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
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  fxToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fxToggleBtnActive: {
    backgroundColor: colors.brandLavenderSurface,
    borderColor: colors.brandLavender,
  },
  fxToggleBadge: {
    fontSize: 12,
    fontWeight: '800',
    fontStyle: 'italic',
    color: colors.brandPurple,
  },
  fxToggleBadgeActive: {
    color: colors.brandPurpleDark,
  },
  fxToggleLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  fxToggleLabelActive: {
    color: colors.brandPurpleDark,
  },
  cardMathBarWrap: {
    marginHorizontal: -spacing.lg,
  },
  subjectsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  subjectChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.chip,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  subjectChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  subjectChipTextActive: {
    color: colors.onPrimary,
  },
  taskInput: {
    minHeight: 84,
    maxHeight: 160,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 21,
  },
  attachmentPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
  },
  previewThumb: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  previewName: {
    flex: 1,
    flexShrink: 1,
    fontSize: 13,
    color: colors.textPrimary,
  },
  attachRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  attachBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  attachBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  primaryBtn: {
    flex: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  primaryBtnDisabled: {
    backgroundColor: colors.elevated,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  primaryBtnTextDisabled: {
    color: colors.textMuted,
  },
  softBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  softBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  createErrorBanner: {
    backgroundColor: colors.sandBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: '#E5CE9E',
    padding: spacing.md,
    gap: spacing.xs,
  },
  createErrorHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  createErrorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.antiCheatText,
  },
  createErrorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 2,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  retryBtnDisabled: {
    opacity: 0.55,
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  focusRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  focusCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  focusIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusValue: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  focusGoal: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  focusLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  focusTrack: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
    marginTop: 2,
  },
  focusFill: {
    height: '100%',
    borderRadius: radii.pill,
    backgroundColor: colors.progressFill,
  },
  focusHint: {
    fontSize: 11,
    color: colors.textMuted,
  },
  activityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailsLink: {
    paddingVertical: 2,
  },
  detailsLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  compactGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 5,
  },
  compactCol: {
    flex: 1,
    gap: 5,
  },
  compactCell: {
    height: 14,
    borderRadius: 4,
  },
  compactCellToday: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
});
