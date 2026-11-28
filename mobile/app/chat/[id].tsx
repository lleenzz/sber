import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatBubble } from '../../src/components/ChatBubble';
import { ChatInputBar } from '../../src/components/ChatInputBar';
import { StepProgressBar } from '../../src/components/StepProgressBar';
import { TaskConditionModal } from '../../src/components/TaskConditionModal';
import { useChats } from '../../src/context/ChatsContext';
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
  const { getChat, sendMessage, sendingSessionIds } = useChats();

  const session = id ? getChat(id) : undefined;
  const isSending = id ? Boolean(sendingSessionIds[id]) : false;

  const [conditionModalOpen, setConditionModalOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const listRef = useRef<FlatList<ChatMessage>>(null);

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
    if (!session?.messages.length) return;
    const timer = setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [session?.messages.length]);

  if (!session) {
    return (
      <SafeAreaView style={styles.missingContainer}>
        <Ionicons name="alert-circle-outline" size={36} color={colors.textMuted} />
        <Text style={styles.missingTitle}>Чат не найден</Text>
        <Pressable style={styles.backHomeBtn} onPress={() => router.replace('/')}>
          <Text style={styles.backHomeText}>К списку чатов</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const subjectMeta = SUBJECT_META[session.subject];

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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Sticky Header */}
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

          <View style={styles.headerTitleCol}>
            <View style={styles.titleMetaRow}>
              <Text style={[styles.subjectText, { color: subjectMeta.accent }]}>
                {subjectMeta.label}
              </Text>
            </View>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {session.title}
            </Text>
          </View>

          <View style={styles.timerPill}>
            <Ionicons name="time-outline" size={13} color={colors.textSecondary} />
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
              size={15}
              color={colors.primary}
            />
            <Text style={styles.conditionBtnText}>Условие</Text>
          </Pressable>
        </View>

        <StepProgressBar
          currentStep={session.currentStep}
          totalSteps={session.totalSteps}
          difficulty={session.difficulty}
          accentColor={subjectMeta.accent}
          isCompleted={session.isCompleted}
        />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
      >
        <FlatList
          ref={listRef}
          data={session.messages}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <ChatBubble message={item} accentColor={subjectMeta.accent} />
          )}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />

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
                color={colors.background}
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
            hasTaskCondition={Boolean(session.taskCondition)}
            onSend={handleSend}
            onStuck={handleStuck}
          />
        )}
      </KeyboardAvoidingView>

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
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: spacing.lg,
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
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleCol: {
    flex: 1,
  },
  titleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  subjectText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  timerText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  conditionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(138, 180, 248, 0.34)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
  },
  conditionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  pressed: {
    opacity: 0.78,
  },
  messagesContent: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
  },
  completedBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    padding: spacing.lg,
  },
  summaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.success,
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
  },
  summaryBtnText: {
    color: colors.background,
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
    borderRadius: radii.pill,
  },
  backHomeText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
});
