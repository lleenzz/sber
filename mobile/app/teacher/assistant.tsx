import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatBubble } from '../../src/components/ChatBubble';
import { KrokratMascot } from '../../src/components/KrokratMascot';
import { KrokratTypingBubble } from '../../src/components/TypingDots';
import { useTeacher } from '../../src/context/TeacherContext';
import { useKeyboardChatFix } from '../../src/hooks/useKeyboardChatFix';
import {
  createSessionApi,
  generateRequestId,
  getErrorMessage,
  sendMessageApi,
} from '../../src/services/api';
import { mockCreateSession, mockSendMessage } from '../../src/services/mockApi';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';
import type { ChatMessage, ChatSession } from '../../src/types/chat';

const QUICK_PROMPTS = [
  'Собрать план лекции по алгоритмам поиска',
  'Придумать входную диагностику',
  'Добавить интерактивный эксперимент',
];

export default function TeacherAssistantScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { activeScenario, createScenarioFromAssistantReply } = useTeacher();

  const [session, setSession] = useState<ChatSession | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [inputText, setInputText] = useState('');
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    failedText?: string;
    requestId?: string;
  } | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const sessionRef = useRef<ChatSession | null>(null);
  const isSendingRef = useRef(false);

  const scrollToBottom = useCallback((animated = true) => {
    listRef.current?.scrollToEnd({ animated });
  }, []);

  const { isKeyboardOpen, androidExtraPadding, containerRef, onRootLayout } =
    useKeyboardChatFix({
      bottomInset: insets.bottom,
      onKeyboardShow: () => scrollToBottom(true),
    });

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const initLectureSession = useCallback(async () => {
    setIsInitializing(true);
    setErrorBanner(null);
    try {
      const created = await createSessionApi({
        subject: activeScenario.subject,
        module: 'lecture',
      });
      sessionRef.current = created;
      setSession(created);
    } catch {
      // Safe local fallback if server is temporarily unreachable
      const fallback = await mockCreateSession({
        subject: activeScenario.subject,
        module: 'lecture',
      });
      sessionRef.current = fallback;
      setSession(fallback);
    } finally {
      setIsInitializing(false);
    }
  }, [activeScenario.subject]);

  useEffect(() => {
    void initLectureSession();
  }, [initLectureSession]);

  useEffect(() => {
    if (!session?.messages.length && !isSending) return;
    const timer = setTimeout(() => {
      scrollToBottom(true);
    }, 80);
    return () => clearTimeout(timer);
  }, [isSending, session?.messages.length, scrollToBottom]);

  useEffect(() => {
    if (!isKeyboardOpen) return;
    const timer = setTimeout(() => {
      scrollToBottom(true);
    }, 80);
    return () => clearTimeout(timer);
  }, [isKeyboardOpen, androidExtraPadding, scrollToBottom]);

  const recommendations = useMemo(() => {
    const categories = new Set(activeScenario.blocks.map(b => b.category));
    const items: string[] = [];

    if (!categories.has('diagnostic')) {
      items.push('Добавьте 5-минутную входную диагностику для проверки базовых идей.');
    } else {
      items.push('Включите в диагностику 1 провокационный вопрос на типичное заблуждение.');
    }

    if (!categories.has('experiment')) {
      items.push('Дополните тему мини-экспериментом или разбором наглядного примера.');
    } else {
      items.push('Сформулируйте критерий наблюдения, чтобы студенты сами сделали вывод из опыта.');
    }

    items.push('Заложите в конце 5 минут на проверку понимания своими словами.');
    return items.slice(0, 3);
  }, [activeScenario.blocks]);

  const sendPrompt = useCallback(
    async (rawText: string, existingRequestId?: string, forceLocal = false) => {
      const trimmed = rawText.trim();
      const currentSession = sessionRef.current;
      if (!trimmed || !currentSession || isSendingRef.current) return;

      const requestId = existingRequestId ?? generateRequestId();
      const isRetry = Boolean(existingRequestId);

      setErrorBanner(null);

      if (!isRetry) {
        const userMessage: ChatMessage = {
          id: `msg_${requestId}`,
          role: 'user',
          text: trimmed,
          createdAt: new Date().toISOString(),
          requestId,
        };
        const optimistic: ChatSession = {
          ...currentSession,
          messages: [...currentSession.messages, userMessage],
        };
        sessionRef.current = optimistic;
        setSession(optimistic);
        setInputText('');
      }

      isSendingRef.current = true;
      setIsSending(true);

      try {
        const latestSession = sessionRef.current ?? currentSession;
        const result = forceLocal
          ? await mockSendMessage(latestSession, {
              sessionId: latestSession.id,
              text: trimmed,
              isStuck: false,
              requestId,
            })
          : await sendMessageApi(latestSession, {
              sessionId: latestSession.id,
              text: trimmed,
              isStuck: false,
              requestId,
            });

        const nextSession: ChatSession = {
          ...latestSession,
          messages: result.syncedMessages ?? [
            ...latestSession.messages,
            result.tutorMessage,
          ],
          updatedAt: result.tutorMessage.createdAt,
        };
        sessionRef.current = nextSession;
        setSession(nextSession);
      } catch (error) {
        setErrorBanner({
          message: getErrorMessage(error),
          failedText: trimmed,
          requestId,
        });
      } finally {
        isSendingRef.current = false;
        setIsSending(false);
      }
    },
    [],
  );

  const handleTransferToConstructor = (replyText: string) => {
    createScenarioFromAssistantReply(
      replyText,
      undefined,
      activeScenario.subject,
    );
    router.push('/teacher/builder');
  };

  const subjectAccent = SUBJECT_META[activeScenario.subject].accent;
  const messages = session?.messages ?? [];
  const canSend = !isInitializing && !isSending && inputText.trim().length > 0;
  const bottomSafePadding = isKeyboardOpen ? 0 : insets.bottom;
  const bottomPadding =
    Platform.OS === 'android' && androidExtraPadding > 0
      ? androidExtraPadding
      : bottomSafePadding;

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
        <Pressable
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/teacher');
            }
          }}
          hitSlop={8}
          style={styles.backBtn}
          accessibilityLabel="Назад"
        >
          <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
        </Pressable>

        <KrokratMascot variant="idea" pixelSize={34} />

        <View style={styles.headerTitleCol}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Крократ · Методист
          </Text>
          <View style={styles.lecturePill}>
            <Ionicons name="easel-outline" size={12} color={colors.primary} />
            <Text style={styles.lecturePillText} numberOfLines={1}>
              Подготовка к лекции
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            void initLectureSession();
          }}
          hitSlop={8}
          style={({ pressed }) => [
            styles.resetBtn,
            pressed && styles.pressed,
          ]}
          accessibilityLabel="Новый диалог"
        >
          <Ionicons name="refresh-outline" size={18} color={colors.primary} />
        </Pressable>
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
            data={messages}
            keyExtractor={item => item.id}
            ListHeaderComponent={
              <View style={styles.improveCard}>
                <View style={styles.improveHeader}>
                  <View style={styles.improveIconBox}>
                    <Ionicons
                      name="sparkles-outline"
                      size={16}
                      color={colors.lavenderText}
                    />
                  </View>
                  <View style={styles.improveHeaderCol}>
                    <Text style={styles.improveTitle}>Как улучшить занятие?</Text>
                    <Text style={styles.improveSub} numberOfLines={1}>
                      Сценарий: «{activeScenario.title}»
                    </Text>
                  </View>
                </View>

                <View style={styles.recList}>
                  {recommendations.map((rec, idx) => (
                    <View key={idx} style={styles.recRow}>
                      <View style={styles.recDot} />
                      <Text style={styles.recText}>{rec}</Text>
                    </View>
                  ))}
                </View>

                <Pressable
                  onPress={() => router.push('/teacher/builder')}
                  style={({ pressed }) => [
                    styles.toConstructorBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.toConstructorBtnText}>
                    Перейти в конструктор
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={15}
                    color={colors.primary}
                  />
                </Pressable>
              </View>
            }
            renderItem={({ item, index }) => {
              const prev = index > 0 ? messages[index - 1] : undefined;
              const next =
                index + 1 < messages.length ? messages[index + 1] : undefined;
              const showAvatar = !prev || prev.role !== item.role;
              const isGroupedWithNext = Boolean(next && next.role === item.role);
              const showTransfer =
                item.role === 'tutor' && index > 0 && item.text.trim().length > 0;

              return (
                <View>
                  <ChatBubble
                    message={item}
                    accentColor={subjectAccent}
                    showAvatar={showAvatar}
                    isGroupedWithNext={isGroupedWithNext && !showTransfer}
                  />
                  {showTransfer ? (
                    <View style={styles.transferRow}>
                      <Pressable
                        onPress={() => handleTransferToConstructor(item.text)}
                        style={({ pressed }) => [
                          styles.transferBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="layers-outline"
                          size={15}
                          color={colors.primary}
                        />
                        <Text style={styles.transferBtnText}>
                          Перенести в конструктор
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            }}
            ListFooterComponent={
              isInitializing || isSending ? (
                <KrokratTypingBubble
                  label={isInitializing ? 'Подключается' : 'Готовит план'}
                />
              ) : null
            }
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onContentSizeChange={() => scrollToBottom(false)}
          />

          {errorBanner ? (
            <View style={styles.errorBanner}>
              <View style={styles.errorTopRow}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={17}
                  color={colors.danger}
                />
                <Text style={styles.errorText}>{errorBanner.message}</Text>
                <Pressable onPress={() => setErrorBanner(null)} hitSlop={8}>
                  <Ionicons name="close" size={17} color={colors.textSecondary} />
                </Pressable>
              </View>
              {errorBanner.failedText ? (
                <View style={styles.errorActions}>
                  <Pressable
                    onPress={() =>
                      void sendPrompt(
                        errorBanner.failedText!,
                        errorBanner.requestId,
                        true,
                      )
                    }
                    disabled={isSending}
                    style={styles.localFallbackBtn}
                  >
                    <Text style={styles.localFallbackText}>Ответить локально</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      void sendPrompt(
                        errorBanner.failedText!,
                        errorBanner.requestId,
                        false,
                      )
                    }
                    disabled={isSending}
                    style={styles.retryBtn}
                  >
                    <Ionicons name="refresh" size={14} color={colors.onPrimary} />
                    <Text style={styles.retryBtnText}>Повторить</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Quick Prompts + Input Bar (without "Я в тупике") */}
          <View style={styles.inputWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
              keyboardShouldPersistTaps="handled"
            >
              {QUICK_PROMPTS.map(prompt => (
                <Pressable
                  key={prompt}
                  onPress={() => void sendPrompt(prompt)}
                  disabled={isInitializing || isSending}
                  style={({ pressed }) => [
                    styles.quickChip,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.quickChipText}>{prompt}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.controlsRow}>
              <View style={styles.inputBox}>
                <TextInput
                  value={inputText}
                  onChangeText={setInputText}
                  placeholder="Опишите тему, аудиторию или этап занятия..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  maxLength={2000}
                  editable={!isInitializing}
                  textAlignVertical="center"
                  style={styles.input}
                />
              </View>

              <Pressable
                onPress={() => void sendPrompt(inputText)}
                disabled={!canSend}
                style={({ pressed }) => [
                  styles.sendBtn,
                  canSend ? styles.sendBtnActive : styles.sendBtnDisabled,
                  pressed && canSend && styles.pressed,
                ]}
                accessibilityLabel="Отправить запрос"
              >
                {isSending ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Ionicons
                    name="arrow-up"
                    size={18}
                    color={canSend ? colors.onPrimary : colors.textMuted}
                  />
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
      </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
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
    gap: 3,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.brandPurpleDark,
    flexShrink: 1,
  },
  lecturePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: colors.mintBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  lecturePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 1,
  },
  resetBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    backgroundColor: colors.softButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  improveCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  improveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  improveIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.lavenderBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  improveHeaderCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  improveTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  improveSub: {
    fontSize: 12,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  recList: {
    gap: spacing.xs,
  },
  recRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  recDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.progressFill,
    marginTop: 6,
  },
  recText: {
    flex: 1,
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  toConstructorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  toConstructorBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  transferRow: {
    paddingLeft: spacing.lg + 30 + spacing.sm,
    paddingRight: spacing.lg,
    marginTop: -spacing.xs,
    marginBottom: spacing.md,
    alignItems: 'flex-start',
  },
  transferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.softButton,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  transferBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 1,
  },
  errorBanner: {
    marginHorizontal: spacing.lg,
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
  errorText: {
    flex: 1,
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.antiCheatText,
  },
  errorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  localFallbackBtn: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  localFallbackText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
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
  retryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  inputWrapper: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  chipsRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  quickChip: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  inputBox: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    maxHeight: 118,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  input: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 20,
    maxHeight: 110,
    paddingVertical: spacing.sm,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnActive: {
    backgroundColor: colors.primary,
  },
  sendBtnDisabled: {
    backgroundColor: colors.elevated,
  },
  pressed: {
    opacity: 0.78,
  },
});
