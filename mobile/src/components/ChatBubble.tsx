import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import type { ChatMessage } from '../types/chat';
import { KrokratMascot } from './KrokratMascot';
import { RichMathText } from './RichMathText';
import { VisualWidgetRenderer } from './widgets/VisualWidgetRenderer';

interface ChatBubbleProps {
  message: ChatMessage;
  accentColor: string;
  /** Show 30px Krokrat avatar next to tutor message; hide on consecutive tutor messages */
  showAvatar?: boolean;
  /** Tighter spacing when next message is from the same sender */
  isGroupedWithNext?: boolean;
}

export function ChatBubble({
  message,
  accentColor,
  showAvatar = true,
  isGroupedWithNext = false,
}: ChatBubbleProps) {
  const isUser = message.role === 'user';

  const bubbleContent = (
    <View
      style={[
        styles.bubble,
        isUser ? styles.userBubble : styles.tutorBubble,
        message.antiCheatTriggered && styles.antiCheatBubble,
      ]}
    >
      {message.antiCheatTriggered ? (
        <View style={styles.antiCheatBanner}>
          <Ionicons
            name="shield-checkmark"
            size={14}
            color={colors.antiCheatText}
          />
          <Text style={styles.antiCheatText}>Прямой ответ заблокирован</Text>
        </View>
      ) : null}

      {message.isStuckRequest ? (
        <View style={[styles.stuckTag, isUser && styles.stuckTagUser]}>
          <Ionicons
            name="help-buoy-outline"
            size={13}
            color={isUser ? colors.onPrimary : colors.primary}
          />
          <Text
            style={[styles.stuckTagText, isUser && styles.stuckTagTextUser]}
          >
            Запрос подсказки
          </Text>
        </View>
      ) : null}

      {message.attachment ? (
        message.attachment.type === 'image' ? (
          <Image
            source={{ uri: message.attachment.uri }}
            style={styles.attachmentImage}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.fileChip}>
            <Ionicons
              name="document-text-outline"
              size={16}
              color={colors.primary}
            />
            <Text style={styles.fileName} numberOfLines={1}>
              {message.attachment.name ?? 'Прикреплённый файл'}
            </Text>
          </View>
        )
      ) : null}

      {!isUser && message.studentContext?.trim() ? (
        <View style={styles.contextBox}>
          <View style={styles.contextHeader}>
            <Ionicons
              name="layers-outline"
              size={12}
              color={colors.textEyebrow}
            />
            <Text style={styles.contextLabel}>Твои рассуждения</Text>
          </View>
          <RichMathText
            text={message.studentContext.trim()}
            style={styles.contextText}
            codeColor={accentColor}
          />
        </View>
      ) : null}

      {message.widget ? <VisualWidgetRenderer widget={message.widget} /> : null}

      <RichMathText
        text={message.text}
        codeColor={isUser ? colors.onPrimary : accentColor}
        inverted={isUser}
        style={isUser ? styles.userMessageText : undefined}
      />
    </View>
  );

  if (isUser) {
    return (
      <View
        style={[
          styles.row,
          styles.rowUser,
          isGroupedWithNext && styles.rowGrouped,
        ]}
      >
        {bubbleContent}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.row,
        styles.rowTutor,
        isGroupedWithNext && styles.rowGrouped,
      ]}
    >
      <View style={styles.avatarSlot}>
        {showAvatar ? <KrokratMascot variant="avatar" size="avatar" /> : null}
      </View>
      <View style={styles.tutorBubbleCol}>{bubbleContent}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  rowGrouped: {
    marginBottom: spacing.xs + 2,
  },
  rowUser: {
    alignItems: 'flex-end',
  },
  rowTutor: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  avatarSlot: {
    width: 30,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  tutorBubbleCol: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
  },
  bubble: {
    maxWidth: '92%',
    flexShrink: 1,
    borderRadius: radii.card,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  userBubble: {
    maxWidth: '86%',
    backgroundColor: colors.primary,
    borderWidth: 0,
    borderBottomRightRadius: 6,
  },
  userMessageText: {
    color: colors.onPrimary,
  },
  tutorBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
  },
  antiCheatBubble: {
    borderColor: '#E5CE9E',
  },
  antiCheatBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.sandBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    alignSelf: 'flex-start',
  },
  antiCheatText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.antiCheatText,
    flexShrink: 1,
  },
  stuckTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  stuckTagUser: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  stuckTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  stuckTagTextUser: {
    color: colors.onPrimary,
  },
  attachmentImage: {
    width: 210,
    maxWidth: '100%',
    height: 150,
    borderRadius: radii.sm,
    backgroundColor: colors.elevated,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fileName: {
    fontSize: 13,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  contextBox: {
    backgroundColor: colors.surfaceSubtle,
    borderLeftWidth: 3,
    borderLeftColor: colors.progressFill,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 3,
  },
  contextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  contextLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textEyebrow,
    letterSpacing: 0.3,
  },
  contextText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
});
