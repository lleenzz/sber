import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import type { ChatMessage } from '../types/chat';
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
      <View
        style={[
          styles.bubble,
          isUser ? styles.userBubble : styles.tutorBubble,
          message.antiCheatTriggered && styles.antiCheatBubble,
        ]}
      >
        {message.antiCheatTriggered ? (
          <View style={styles.antiCheatBanner}>
            <Ionicons name="shield-checkmark" size={14} color={colors.warning} />
            <Text style={styles.antiCheatText}>Прямой ответ заблокирован</Text>
          </View>
        ) : null}

        {message.isStuckRequest ? (
          <View style={styles.stuckTag}>
            <Ionicons name="help-buoy-outline" size={13} color={colors.cs} />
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

        <RichMathText text={message.text} codeColor={accentColor} />

        {message.widget ? <VisualWidgetRenderer widget={message.widget} /> : null}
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
  bubble: {
    maxWidth: '88%',
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  userBubble: {
    backgroundColor: 'rgba(138, 180, 248, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(138, 180, 248, 0.34)',
    borderBottomRightRadius: 6,
  },
  tutorBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderBottomLeftRadius: 6,
  },
  antiCheatBubble: {
    borderColor: 'rgba(253, 214, 99, 0.5)',
  },
  antiCheatBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.warningMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    alignSelf: 'flex-start',
  },
  antiCheatText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.warning,
  },
  stuckTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  stuckTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.cs,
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
    backgroundColor: colors.elevated,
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
});
