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
}

export function ChatBubble({ message, accentColor }: ChatBubbleProps) {
  const isUser = message.role === 'user';

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowTutor]}>
      {!isUser ? (
        <View style={styles.tutorHeader}>
          <KrokratMascot variant="think" size="avatar" />
          <Text style={styles.tutorName}>Крократ</Text>
        </View>
      ) : null}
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
          <View style={styles.stuckTag}>
            <Ionicons name="help-buoy-outline" size={13} color={colors.primary} />
            <Text style={styles.stuckTagText}>Запрос подсказки</Text>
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

        <RichMathText text={message.text} codeColor={accentColor} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  rowUser: {
    alignItems: 'flex-end',
  },
  rowTutor: {
    alignItems: 'flex-start',
  },
  tutorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  tutorName: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brandPurpleDark,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: radii.card,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  userBubble: {
    backgroundColor: colors.mintBg,
    borderWidth: 0,
    borderBottomRightRadius: 6,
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
  },
  stuckTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  stuckTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  attachmentImage: {
    width: 220,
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
