import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StepProgressBar } from '../../src/components/StepProgressBar';
import { useChats } from '../../src/context/ChatsContext';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';
import type { ChatSession, MessageAttachment, SubjectId } from '../../src/types/chat';
import {
  pickDocumentFile,
  pickImageFromGallery,
  takePhotoWithCamera,
} from '../../src/utils/attachments';

const SUBJECTS: SubjectId[] = ['physics', 'math', 'cs'];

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

function pluralizeDays(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'дня';
  return 'дней';
}

export default function ChatsTabScreen() {
  const router = useRouter();
  const { sessions, stats, isLoaded, createChat, deleteChat } = useChats();

  const [subject, setSubject] = useState<SubjectId>('physics');
  const [taskText, setTaskText] = useState('');
  const [attachment, setAttachment] = useState<MessageAttachment | undefined>(
    undefined,
  );
  const [isCreating, setIsCreating] = useState(false);

  const activeSubjectMeta = SUBJECT_META[subject];
  const hasDraftTask = taskText.trim().length > 0 || Boolean(attachment);
  const goalRatio = Math.min(1, stats.todaySteps / Math.max(stats.dailyGoal, 1));
  const goalReached = stats.todaySteps >= stats.dailyGoal;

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
    const file = await pickDocumentFile();
    if (file) setAttachment(file);
  };

  const handleStartWithTask = async () => {
    if (!hasDraftTask || isCreating) return;
    setIsCreating(true);
    try {
      const session = await createChat({
        subject,
        initialTaskText: taskText.trim(),
        initialAttachment: attachment,
      });
      setTaskText('');
      setAttachment(undefined);
      router.push(`/chat/${session.id}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleStartEmpty = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const session = await createChat({ subject });
      router.push(`/chat/${session.id}`);
    } finally {
      setIsCreating(false);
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

  const renderHeader = () => (
    <View style={styles.quickStartSection}>
      {/* Brand Header */}
      <View style={styles.brandRow}>
        <View style={styles.brandBadge}>
          <Ionicons name="sparkles" size={18} color={colors.primary} />
        </View>
        <View style={styles.brandTextCol}>
          <Text style={styles.brandTitle}>Socratik</Text>
          <Text style={styles.brandSubtitle}>
            ИИ-наставник без готовых ответов
          </Text>
        </View>
      </View>

      {/* Compact Daily Progress Card */}
      <Pressable
        onPress={() => router.push('/(tabs)/progress')}
        style={({ pressed }) => [styles.dailyCard, pressed && styles.pressed]}
      >
        <View style={styles.dailyTopRow}>
          <View style={styles.dailyTitleRow}>
            <Ionicons
              name="flash"
              size={15}
              color={goalReached ? colors.success : colors.primary}
            />
            <Text style={styles.dailyTitle}>
              Сегодня: {stats.todaySteps} из {stats.dailyGoal} шагов
            </Text>
          </View>
          <View style={styles.streakBadge}>
            <Ionicons name="flame" size={13} color={colors.warning} />
            <Text style={styles.streakText}>
              {stats.streakDays} {pluralizeDays(stats.streakDays)}
            </Text>
          </View>
        </View>

        <View style={styles.dailyTrack}>
          <View
            style={[
              styles.dailyFill,
              {
                width: `${Math.round(goalRatio * 100)}%`,
                backgroundColor: goalReached ? colors.success : colors.primary,
              },
            ]}
          />
        </View>
      </Pressable>

      {/* Quick Start Card */}
      <View style={styles.quickCard}>
        <Text style={styles.sectionTitle}>Быстрый старт</Text>

        {/* Subject Selector */}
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
                  selected && {
                    backgroundColor: meta.muted,
                    borderColor: meta.accent,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.subjectChipText,
                    selected && { color: meta.accent },
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Task Input */}
        <TextInput
          value={taskText}
          onChangeText={setTaskText}
          placeholder={`Введи свою задачу по предмету «${activeSubjectMeta.label}»...`}
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
          style={styles.taskInput}
        />

        {/* Attachment preview */}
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

        {/* Attachment Buttons */}
        <View style={styles.attachRow}>
          <Pressable
            onPress={handlePickPhoto}
            style={({ pressed }) => [
              styles.attachBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="camera-outline" size={16} color={colors.physics} />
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
              color={colors.math}
            />
            <Text style={styles.attachBtnText}>Файл (.pdf / .txt)</Text>
          </Pressable>
        </View>

        {/* Action Buttons */}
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
              <>
                <Ionicons
                  name="play"
                  size={15}
                  color={hasDraftTask ? colors.onPrimary : colors.textMuted}
                />
                <Text
                  style={[
                    styles.primaryBtnText,
                    !hasDraftTask && styles.primaryBtnTextDisabled,
                  ]}
                >
                  Начать разбор
                </Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={handleStartEmpty}
            disabled={isCreating}
            style={({ pressed }) => [
              styles.secondaryBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryBtnText}>Пустой чат</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.listHeaderRow}>
        <Text style={styles.sectionTitle}>Мои чаты</Text>
        <Text style={styles.chatCount}>{sessions.length}</Text>
      </View>
    </View>
  );

  const renderChatCard = ({ item }: { item: ChatSession }) => {
    const meta = SUBJECT_META[item.subject];
    const progressLabel = item.isCompleted
      ? 'Решено'
      : item.currentStep === 0
        ? 'Ожидает условие'
        : `${item.currentStep}/${item.totalSteps} шага`;

    return (
      <Pressable
        onPress={() => router.push(`/chat/${item.id}`)}
        style={({ pressed }) => [styles.chatCard, pressed && styles.pressed]}
      >
        <View style={styles.chatCardTop}>
          <View style={[styles.subjectBadge, { backgroundColor: meta.muted }]}>
            <Text style={[styles.subjectBadgeText, { color: meta.accent }]}>
              {meta.label}
            </Text>
          </View>

          <View style={styles.chatCardRight}>
            <Text style={styles.timestamp}>{formatTimestamp(item.updatedAt)}</Text>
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

        {/* Segmented Step Progress */}
        <StepProgressBar
          currentStep={item.currentStep}
          totalSteps={item.totalSteps}
          difficulty={item.difficulty}
          accentColor={meta.accent}
          isCompleted={item.isCompleted}
          compact
        />

        <View style={styles.chatCardBottom}>
          <View
            style={[
              styles.progressPill,
              item.isCompleted && styles.progressPillDone,
            ]}
          >
            <Ionicons
              name={item.isCompleted ? 'checkmark-circle' : 'layers-outline'}
              size={13}
              color={item.isCompleted ? colors.success : meta.accent}
            />
            <Text
              style={[
                styles.progressText,
                { color: item.isCompleted ? colors.success : colors.textSecondary },
              ]}
            >
              {progressLabel}
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.textMuted}
          />
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={sessions}
        keyExtractor={item => item.id}
        renderItem={renderChatCard}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          isLoaded ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="chatbubbles-outline"
                size={28}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>Пока нет активных чатов</Text>
              <Text style={styles.emptySubtitle}>
                Введи условие своей задачи выше или открой пустой чат — наставник
                поможет разобраться по шагам.
              </Text>
            </View>
          ) : (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.primary} />
            </View>
          )
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  quickStartSection: {
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  brandBadge: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(138, 180, 248, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTextCol: {
    flex: 1,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  dailyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  dailyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dailyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dailyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.warningMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  streakText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.warning,
  },
  dailyTrack: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.elevated,
    overflow: 'hidden',
  },
  dailyFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  quickCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subjectsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  subjectChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
  },
  subjectChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  taskInput: {
    minHeight: 84,
    maxHeight: 160,
    backgroundColor: colors.elevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 21,
  },
  attachmentPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.elevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.sm,
  },
  previewThumb: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  previewName: {
    flex: 1,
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
    backgroundColor: colors.elevated,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.sm,
  },
  attachBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
  },
  primaryBtnDisabled: {
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  primaryBtnTextDisabled: {
    color: colors.textMuted,
  },
  secondaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.elevated,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.md,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  chatCount: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  chatCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
  },
  chatCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subjectBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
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
    fontWeight: '600',
    color: colors.textPrimary,
    lineHeight: 21,
  },
  chatCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.elevated,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  progressPillDone: {
    backgroundColor: colors.successMuted,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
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
    paddingVertical: spacing.xxl,
    alignItems: 'center',
  },
});
