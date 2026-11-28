import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatBubble } from '../../src/components/ChatBubble';
import { ChatInputBar } from '../../src/components/ChatInputBar';
import { KrokratMascot } from '../../src/components/KrokratMascot';
import { StepProgressBar } from '../../src/components/StepProgressBar';
import { TaskConditionModal } from '../../src/components/TaskConditionModal';
import { TutorModelPicker } from '../../src/components/TutorModelPicker';
import { KrokratTypingBubble } from '../../src/components/TypingDots';
import { useChats } from '../../src/context/ChatsContext';
import { useKeyboardChatFix } from '../../src/hooks/useKeyboardChatFix';
import { getApiConfig, subscribeApiConfig } from '../../src/services/config';
import { buildGreetingText } from '../../src/services/mockApi';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';
import type { ChatMessage, MessageAttachment } from '../../src/types/chat';

function formatSessionTimer(totalSeconds: number): string {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    getChat,
    sendMessage,
    retryLastMessage,
    clearSessionError,
    sendingSessionIds,
    sessionErrors,
    isLoaded,
    setReplyModel,
  } = useChats();

  const session = id ? getChat(id) : undefined;
  const isSending = id ? Boolean(sendingSessionIds[id]) : false;
  const sessionError = id ? sessionErrors[id] : undefined;

  const [conditionModalOpen, setConditionModalOpen] = useState(false);
  const [apiConfig, setApiConfig] = useState(getApiConfig);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [clearDraftOnSuccess, setClearDraftOnSuccess] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  useEffect(() => subscribeApiConfig(setApiConfig), []);

  const scrollToBottom = useCallback((animated = true) => {
    listRef.current?.scrollToEnd({ animated });
  }, []);

  const { isKeyboardOpen, androidExtraPadding, containerRef, onRootLayout } =
    useKeyboardChatFix({
      bottomInset: insets.bottom,
      onKeyboardShow: () => scrollToBottom(true),
    });

  const restoredDraft = useMemo(() => {
    if (!sessionError || sessionError.failedInput.isStuck) return null;
    const draftId =
      sessionError.failedInput.requestId ?? sessionError.message;
    return {
      id: draftId,
      text: sessionError.failedInput.text,
      attachment: sessionError.failedInput.attachment,
    };
  }, [sessionError]);

  useEffect(() => {
    setElapsedSeconds(0);
  }, [id]);

  useEffect(() => {
    if (!session || session.isCompleted) return;
    const interval = setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [session?.id, session?.isCompleted]);

  useEffect(() => {
    if (!session?.messages.length && !isSending) return;
    const timer = setTimeout(() => {
      scrollToBottom(true);
    }, 80);
    return () => clearTimeout(timer);
  }, [session?.messages.length, isSending, scrollToBottom]);

  useEffect(() => {
    if (!isKeyboardOpen) return;
    const timer = setTimeout(() => {
      scrollToBottom(true);
    }, 80);
    return () => clearTimeout(timer);
  }, [isKeyboardOpen, androidExtraPadding, scrollToBottom]);

  if (!session) {
    return (
      <SafeAreaView
        style={styles.missingContainer}
        edges={['top', 'bottom']}
      >
        {!isLoaded ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <>
            <Ionicons name="alert-circle-outline" size={36} color={colors.textMuted} />
            <Text style={styles.missingTitle}>Чат не найден</Text>
            <Pressable style={styles.backHomeBtn} onPress={() => router.replace('/')}>
              <Text style={styles.backHomeText}>На главную</Text>
            </Pressable>
          </>
        )}
      </SafeAreaView>
    );
  }

  const subjectMeta = SUBJECT_META[session.subject];
  const showWelcomeCard =
    session.module !== 'lecture' &&
    (session.messages.length === 0 || Boolean(session.awaitingTask));

  const bottomSafePadding = isKeyboardOpen ? 0 : insets.bottom;
  const bottomPadding =
    Platform.OS === 'android' && androidExtraPadding > 0
      ? androidExtraPadding
      : bottomSafePadding;

  const handleSend = async (text: string, attachment?: MessageAttachment) => {
    const res = await sendMessage({
      sessionId: session.id,
      text,
      attachment,
    });
    if (res?.isCompleted) {
      setTimeout(() => {
        router.push(`/summary/${session.id}`);
      }, 350);
    }
  };

  const handleStuck = async () => {
    await sendMessage({
      sessionId: session.id,
      text: '',
      isStuck: true,
    });
  };

  const handleRetry = async () => {
    if (!sessionError || isSending) return;
    const failed = sessionError.failedInput;
    const res = await retryLastMessage(session.id);
    if (res) {
      if (!failed.isStuck && failed.text) {
        setClearDraftOnSuccess({
          id: `${failed.requestId ?? Date.now()}_ok`,
          text: failed.text,
        });
      }
      if (res.isCompleted) {
        setTimeout(() => {
          router.push(`/summary/${session.id}`);
        }, 350);
      }
    }
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top']}
    >
      <View
        ref={containerRef}
        style={styles.flex}
        onLayout={onRootLayout}
      >
        {/* Sticky Header with Krokrat avatar & name shown once */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            style={styles.backBtn}
            accessibilityLabel="Назад"
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </Pressable>

          <KrokratMascot variant="purple" pixelSize={34} />

          <View style={styles.headerTitleCol}>
            <View style={styles.titleMetaRow}>
              <Text style={styles.krokratHeaderName} numberOfLines={1}>
                Крократ
              </Text>
              <Text style={styles.metaDot}>·</Text>
              <Text
                style={[styles.subjectText, { color: subjectMeta.accent }]}
                numberOfLines={1}
              >
                {subjectMeta.shortLabel}
              </Text>
            </View>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {session.title}
            </Text>
          </View>

          <View style={styles.timerPill}>
            <Ionicons name="time-outline" size={12} color={colors.textSecondary} />
            <Text style={styles.timerText}>{formatSessionTimer(elapsedSeconds)}</Text>
          </View>

          <Pressable
            onPress={() => setConditionModalOpen(true)}
            style={({ pressed }) => [
              styles.conditionBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="document-text-outline"
              size={14}
              color={colors.primary}
            />
            <Text style={styles.conditionBtnText} numberOfLines={1}>
              Условие
            </Text>
          </Pressable>
        </View>

        {session.backendToken && !apiConfig.useMock && !session.isCompleted ? (
          <TutorModelPicker model={session.replyModel} disabled={isSending} onChange={model => setReplyModel(session.id, model)} />
        ) : null}

        {session.module === 'lecture' ? (
          <View style={styles.lecturePill}>
            <Ionicons name="easel-outline" size={14} color={colors.primary} />
            <Text style={styles.lecturePillText}>
              Режим подготовки к лекции
            </Text>
          </View>
        ) : (
          <StepProgressBar
            currentStep={session.currentStep}
            totalSteps={session.totalSteps}
            visibleProgress={session.visibleProgress}
            awaitingTask={session.awaitingTask}
            difficulty={session.difficulty}
            accentColor={colors.progressFill}
            isCompleted={session.isCompleted}
          />
        )}
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        enabled={Platform.OS === 'ios'}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <View
          style={[
            styles.flex,
            { paddingBottom: bottomPadding },
          ]}
        >
          <FlatList
            ref={listRef}
            data={session.messages}
            keyExtractor={item => item.id}
            ListHeaderComponent={
              showWelcomeCard ? (
                <View style={styles.welcomeCard}>
                  <KrokratMascot variant="wave" size="card" />
                  <View style={styles.welcomeBody}>
                    <View style={styles.welcomeBadge}>
                      <Text style={styles.welcomeBadgeText}>
                        Привет! Я Крократ
                      </Text>
                    </View>
                    <Text style={styles.welcomeText}>
                      {session.messages.length === 0
                        ? buildGreetingText(session.subject)
                        : `Отправь условие задачи по предмету «${subjectMeta.label}» текстом, фото или файлом (PDF / DOCX) — разберём шаг за шагом.`}
                    </Text>
                  </View>
                </View>
              ) : null
            }
            renderItem={({ item, index }) => {
              const prev = index > 0 ? session.messages[index - 1] : undefined;
              const next =
                index + 1 < session.messages.length
                  ? session.messages[index + 1]
                  : undefined;
              const showAvatar = !prev || prev.role !== item.role;
              const isGroupedWithNext = Boolean(next && next.role === item.role);
              return (
                <ChatBubble
                  message={item}
                  accentColor={subjectMeta.accent}
                  showAvatar={showAvatar}
                  isGroupedWithNext={isGroupedWithNext}
                />
              );
            }}
            ListFooterComponent={
              isSending ? <KrokratTypingBubble label="Думает" /> : null
            }
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onContentSizeChange={() => scrollToBottom(false)}
          />

          {sessionError && !session.isCompleted ? (
            <View style={styles.errorBanner}>
              <View style={styles.errorTopRow}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={18}
                  color={colors.danger}
                  style={styles.errorIcon}
                />
                <Text style={styles.errorText}>{sessionError.message}</Text>
                <Pressable
                  onPress={() => clearSessionError(session.id)}
                  hitSlop={8}
                  accessibilityLabel="Скрыть ошибку"
                >
                  <Ionicons name="close" size={18} color={colors.textSecondary} />
                </Pressable>
              </View>
              <View style={styles.errorActions}>
                <Pressable
                  onPress={handleRetry}
                  disabled={isSending}
                  style={({ pressed }) => [
                    styles.retryBtn,
                    isSending && styles.retryBtnDisabled,
                    pressed && !isSending && styles.pressed,
                  ]}
                >
                  <Ionicons name="refresh" size={14} color={colors.onPrimary} />
                  <Text style={styles.retryBtnText}>Повторить</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {session.isCompleted ? (
            <View style={styles.completedBar}>
              <Pressable
                onPress={() => router.push(`/summary/${session.id}`)}
                style={({ pressed }) => [
                  styles.summaryBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={colors.onPrimary}
                />
                <Text style={styles.summaryBtnText}>
                  Открыть итоги разбора
                </Text>
              </Pressable>
            </View>
          ) : (
            <ChatInputBar
              subject={session.subject}
              isSending={isSending}
              hasTaskCondition={
                !session.awaitingTask && Boolean(session.taskCondition)
              }
              stuckDisabled={
                Boolean(session.awaitingTask) || session.module === 'lecture'
              }
              restoredDraft={restoredDraft}
              clearDraftOnSuccess={clearDraftOnSuccess}
              onSend={handleSend}
              onStuck={handleStuck}
            />
          )}
        </View>
      </KeyboardAvoidingView>
      </View>

      <TaskConditionModal
        visible={conditionModalOpen}
        onClose={() => setConditionModalOpen(false)}
        subject={session.subject}
        taskCondition={session.taskCondition}
        taskAttachment={session.taskAttachment}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  titleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  krokratHeaderName: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.brandPurpleDark,
  },
  metaDot: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  subjectText: {
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  timerText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  conditionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.mintBg,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 7,
    borderRadius: radii.md,
  },
  conditionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  lecturePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    backgroundColor: colors.mintBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  lecturePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.78,
  },
  messagesContent: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
  },
  welcomeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.brandLavenderSurface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: '#E2D8FA',
  },
  welcomeBody: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  welcomeBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#E2D8FA',
  },
  welcomeBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.brandPurpleDark,
  },
  welcomeText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  errorBanner: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.sandBg,
    borderWidth: 1,
    borderColor: '#E5CE9E',
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  errorIcon: {
    marginTop: 1,
  },
  errorText: {
    flex: 1,
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors.antiCheatText,
    fontWeight: '600',
  },
  errorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  retryBtnDisabled: {
    opacity: 0.55,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  completedBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: spacing.lg,
  },
  summaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  summaryBtnText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  missingContainer: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.md,
  },
  missingTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  backHomeBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
  },
  backHomeText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
});
