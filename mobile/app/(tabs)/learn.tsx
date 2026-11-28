import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StepProgressBar } from '../../src/components/StepProgressBar';
import { useChats } from '../../src/context/ChatsContext';
import { getErrorMessage } from '../../src/services/api';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';
import type { BackendModule, ChatSession, SubjectId } from '../../src/types/chat';

interface CurriculumTopic {
  id: string;
  subject: SubjectId;
  module: BackendModule;
  title: string;
  subtitle: string;
}

const CURRICULUM_TOPICS: CurriculumTopic[] = [
  {
    id: 'linear-equations',
    subject: 'math',
    module: 'linear-equations',
    title: 'Линейные уравнения',
    subtitle: 'Преобразования равенства и проверка корня',
  },
  {
    id: 'physics',
    subject: 'physics',
    module: 'physics',
    title: 'Равномерное движение',
    subtitle: 'Перевод единиц, скорость и путь',
  },
  {
    id: 'binary-search',
    subject: 'cs',
    module: 'binary-search',
    title: 'Бинарный поиск',
    subtitle: 'Середина, границы и условие остановки',
  },
];

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hours}:${mins}`;

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}`;
}

export default function LearnTabScreen() {
  const router = useRouter();
  const { sessions, mistakeLog, isLoaded, createChat, deleteChat } = useChats();
  const [isCreating, setIsCreating] = useState(false);
  const [creatingTopicId, setCreatingTopicId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  const unresolvedMistakesCount = useMemo(
    () => mistakeLog.filter(entry => !entry.resolved).length,
    [mistakeLog],
  );

  const handleOpenCleanChat = async () => {
    if (isCreating) return;
    setCreateError(null);
    setIsCreating(true);
    try {
      const session = await createChat({ subject: 'math', module: 'custom' });
      router.push(`/chat/${session.id}`);
    } catch (error) {
      const message = getErrorMessage(error);
      setCreateError(message);
      if (Platform.OS !== 'web') {
        Alert.alert('Ошибка подключения', message);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleStartModule = async (topic: CurriculumTopic) => {
    if (isCreating) return;
    setCreateError(null);
    setIsCreating(true);
    setCreatingTopicId(topic.id);
    try {
      const existing = sessions.find(session => session.module === topic.module && !session.isCompleted);
      const session = existing ?? await createChat({
        subject: topic.subject,
        module: topic.module,
      });
      router.push(`/chat/${session.id}`);
    } catch (error) {
      const message = getErrorMessage(error);
      setCreateError(message);
      if (Platform.OS !== 'web') {
        Alert.alert('Ошибка подключения', message);
      }
    } finally {
      setIsCreating(false);
      setCreatingTopicId(null);
    }
  };

  const handleDeleteChat = (item: ChatSession) => {
    if (Platform.OS === 'web') {
      deleteChat(item.id);
      return;
    }
    Alert.alert(
      'Удалить чат?',
      `Сессия «${item.title}» будет удалена без возможности восстановления.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => deleteChat(item.id),
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Обучение</Text>
          <Text style={styles.screenSubtitle}>
            Твоё пространство для открытий.
          </Text>
        </View>

        {/* 2x2 Action Tiles Grid */}
        <View style={styles.tilesGrid}>
          <View style={styles.tilesRow}>
            <Pressable
              onPress={handleOpenCleanChat}
              disabled={isCreating}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.tileIcon, { backgroundColor: colors.mintBg }]}>
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={20}
                  color={colors.mintText}
                />
              </View>
              <Text style={styles.tileTitle}>Крократ</Text>
              <Text style={styles.tileSub}>Открыть чистый чат</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/(tabs)/map')}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.tileIcon, { backgroundColor: colors.blueBg }]}>
                <Ionicons
                  name="git-network-outline"
                  size={20}
                  color={colors.blueText}
                />
              </View>
              <Text style={styles.tileTitle}>Карта знаний</Text>
              <Text style={styles.tileSub}>Связи и темы</Text>
            </Pressable>
          </View>

          <View style={styles.tilesRow}>
            <Pressable
              onPress={() => router.push('/mistakes')}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.tileIcon, { backgroundColor: colors.sandBg }]}>
                <Ionicons
                  name="journal-outline"
                  size={20}
                  color={colors.sandText}
                />
              </View>
              <Text style={styles.tileTitle}>Дневник ошибок</Text>
              <Text style={styles.tileSub}>Трудные переходы</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/(tabs)/progress')}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.tileIcon, { backgroundColor: colors.lavenderBg }]}>
                <Ionicons
                  name="stats-chart-outline"
                  size={20}
                  color={colors.lavenderText}
                />
              </View>
              <Text style={styles.tileTitle}>Прогресс</Text>
              <Text style={styles.tileSub}>Ритм и аналитика</Text>
            </Pressable>
          </View>
        </View>

        {/* Built-in Curriculum Modules */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Учебные модули</Text>
            <Text style={styles.countBadge}>{CURRICULUM_TOPICS.length}</Text>
          </View>

          {createError ? (
            <View style={styles.errorBanner}>
              <Ionicons
                name="cloud-offline-outline"
                size={16}
                color={colors.danger}
              />
              <Text style={styles.errorBannerText}>{createError}</Text>
              <Pressable onPress={() => setCreateError(null)} hitSlop={8}>
                <Ionicons name="close" size={16} color={colors.textSecondary} />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.chatsList}>
            {CURRICULUM_TOPICS.map(topic => {
              const meta = SUBJECT_META[topic.subject];
              const isTopicLoading = creatingTopicId === topic.id;
              return (
                <Pressable
                  key={topic.id}
                  onPress={() => handleStartModule(topic)}
                  disabled={isCreating}
                  style={({ pressed }) => [
                    styles.moduleCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.subjectBadge,
                      { backgroundColor: meta.muted },
                    ]}
                  >
                    <Text
                      style={[
                        styles.subjectBadgeText,
                        { color: meta.accent },
                      ]}
                    >
                      {meta.shortLabel}
                    </Text>
                  </View>

                  <View style={styles.moduleInfo}>
                    <Text style={styles.moduleTitle}>{topic.title}</Text>
                    <Text style={styles.moduleSub}>{topic.subtitle}</Text>
                  </View>

                  {isTopicLoading ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons
                      name="play-circle-outline"
                      size={22}
                      color={colors.primary}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Continue Sessions */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Продолжить</Text>
            <Text style={styles.countBadge}>{sessions.length}</Text>
          </View>

          {!isLoaded ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : sessions.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="book-outline"
                size={26}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>Пока нет активных разборов</Text>
              <Text style={styles.emptySubtitle}>
                Выбери модуль выше, нажми «Крократ» или введи свою задачу на
                главной.
              </Text>
            </View>
          ) : (
            <View style={styles.chatsList}>
              {sessions.map(item => {
                const meta = SUBJECT_META[item.subject];
                const progressLabel = item.isCompleted
                  ? 'Решено'
                  : item.module === 'lecture'
                    ? 'Подготовка к лекции'
                    : item.awaitingTask || item.currentStep === 0
                      ? 'Ожидает условие'
                      : typeof item.visibleProgress === 'number'
                        ? `Прогресс ${item.visibleProgress}%`
                        : `${item.currentStep}/${item.totalSteps} шага`;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => router.push(`/chat/${item.id}`)}
                    style={({ pressed }) => [
                      styles.chatCard,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.chatCardTop}>
                      <View
                        style={[
                          styles.subjectBadge,
                          { backgroundColor: meta.muted },
                        ]}
                      >
                        <Text
                          style={[
                            styles.subjectBadgeText,
                            { color: meta.accent },
                          ]}
                        >
                          {meta.label}
                        </Text>
                      </View>

                      <View style={styles.chatCardRight}>
                        <Text style={styles.timestamp}>
                          {formatTimestamp(item.updatedAt)}
                        </Text>
                        <Pressable
                          onPress={() => handleDeleteChat(item)}
                          hitSlop={10}
                          style={styles.deleteBtn}
                          accessibilityLabel="Удалить чат"
                        >
                          <Ionicons
                            name="trash-outline"
                            size={16}
                            color={colors.textMuted}
                          />
                        </Pressable>
                      </View>
                    </View>

                    <Text style={styles.chatTitle} numberOfLines={2}>
                      {item.title}
                    </Text>

                    {item.module !== 'lecture' ? (
                      <StepProgressBar
                        currentStep={item.currentStep}
                        totalSteps={item.totalSteps}
                        visibleProgress={item.visibleProgress}
                        awaitingTask={item.awaitingTask}
                        difficulty={item.difficulty}
                        accentColor={colors.progressFill}
                        isCompleted={item.isCompleted}
                        compact
                      />
                    ) : null}

                    <View style={styles.chatCardBottom}>
                      <Text
                        style={[
                          styles.progressLabel,
                          item.isCompleted && { color: colors.mintText },
                        ]}
                      >
                        {progressLabel}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={colors.textMuted}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Consolidation / Mistakes Card */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Закрепление</Text>

          <Pressable
            onPress={() => router.push('/mistakes')}
            style={({ pressed }) => [
              styles.mistakesCard,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.tileIcon, { backgroundColor: colors.sandBg }]}>
              <Ionicons
                name="journal-outline"
                size={20}
                color={colors.sandText}
              />
            </View>

            <View style={styles.mistakesInfo}>
              <Text style={styles.mistakesTitle}>Дневник ошибок</Text>
              <Text style={styles.mistakesSub}>
                {unresolvedMistakesCount > 0
                  ? `Неразобранных записей: ${unresolvedMistakesCount}`
                  : mistakeLog.length > 0
                    ? `Все записи разобраны (${mistakeLog.length})`
                    : 'Сложные места сохраняются здесь автоматически'}
              </Text>
            </View>

            <View
              style={[
                styles.mistakesBadge,
                unresolvedMistakesCount === 0 && styles.mistakesBadgeDone,
              ]}
            >
              <Text
                style={[
                  styles.mistakesBadgeText,
                  unresolvedMistakesCount === 0 && { color: colors.mintText },
                ]}
              >
                {unresolvedMistakesCount}
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </Pressable>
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
  tilesGrid: {
    gap: spacing.md,
  },
  tilesRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  tileTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tileSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  countBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  chatsList: {
    gap: spacing.md,
  },
  moduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  moduleInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  moduleTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  moduleSub: {
    fontSize: 12,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.sandBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: '#E5CE9E',
    padding: spacing.md,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.antiCheatText,
  },
  chatCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  chatCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  subjectBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    flexShrink: 1,
  },
  subjectBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chatCardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  timestamp: {
    fontSize: 12,
    color: colors.textMuted,
  },
  deleteBtn: {
    padding: 2,
  },
  chatTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 21,
  },
  chatCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressLabel: {
    flex: 1,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  loadingBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  mistakesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  mistakesInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  mistakesTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  mistakesSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  mistakesBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: radii.pill,
    backgroundColor: colors.sandBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  mistakesBadgeDone: {
    backgroundColor: colors.mintBg,
  },
  mistakesBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.sandText,
  },
  pressed: {
    opacity: 0.78,
  },
});
