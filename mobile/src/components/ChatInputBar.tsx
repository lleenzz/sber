import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import type { MessageAttachment, SubjectId } from '../types/chat';
import {
  pickDocumentFile,
  pickImageFromGallery,
  takePhotoWithCamera,
} from '../utils/attachments';

interface ChatInputBarProps {
  subject: SubjectId;
  disabled?: boolean;
  isSending?: boolean;
  hasTaskCondition: boolean;
  stuckDisabled?: boolean;
  restoredDraft?: {
    id: string;
    text: string;
    attachment?: MessageAttachment;
  } | null;
  clearDraftOnSuccess?: {
    id: string;
    text: string;
  } | null;
  onSend: (text: string, attachment?: MessageAttachment) => void;
  onStuck: () => void;
}

const SYMBOLS_BY_SUBJECT: Record<SubjectId, string[]> = {
  physics: ['α', 'μ', '·', '²', '√', '→', '∞', '≤'],
  math: ['α', 'μ', '·', '²', '√', '→', '∞', '≤'],
  cs: ['<=', '!=', '[]', '//', 'O(log n)', '->'],
};

export function ChatInputBar({
  subject,
  disabled = false,
  isSending = false,
  hasTaskCondition,
  stuckDisabled = false,
  restoredDraft,
  clearDraftOnSuccess,
  onSend,
  onStuck,
}: ChatInputBarProps) {
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<MessageAttachment | undefined>(
    undefined,
  );
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');
  const lastRestoredIdRef = useRef<string | null>(null);
  const lastClearedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!restoredDraft || restoredDraft.id === lastRestoredIdRef.current) {
      return;
    }
    lastRestoredIdRef.current = restoredDraft.id;
    setText(prev => (prev.trim().length === 0 ? restoredDraft.text : prev));
    if (restoredDraft.attachment) {
      setAttachment(prev => prev ?? restoredDraft.attachment);
    }
  }, [restoredDraft]);

  useEffect(() => {
    if (
      !clearDraftOnSuccess ||
      clearDraftOnSuccess.id === lastClearedIdRef.current
    ) {
      return;
    }
    lastClearedIdRef.current = clearDraftOnSuccess.id;
    setText(prev =>
      prev.trim() === clearDraftOnSuccess.text.trim() ? '' : prev,
    );
    setAttachment(undefined);
  }, [clearDraftOnSuccess]);

  const symbols = SYMBOLS_BY_SUBJECT[subject];
  const canSend =
    !disabled && !isSending && (text.trim().length > 0 || Boolean(attachment));

  const handleInsertSymbol = (sym: string) => {
    setText(prev => `${prev}${sym}`);
  };

  const handleSend = () => {
    if (!canSend) return;
    const trimmed = text.trim();
    const attached = attachment;
    setText('');
    setAttachment(undefined);
    setAttachMenuOpen(false);
    onSend(trimmed, attached);
  };

  const handleAttachGallery = async () => {
    setAttachMenuOpen(false);
    const picked = await pickImageFromGallery();
    if (picked) setAttachment(picked);
  };

  const handleAttachCamera = async () => {
    setAttachMenuOpen(false);
    const picked = await takePhotoWithCamera();
    if (picked) setAttachment(picked);
  };

  const handleAttachFile = async () => {
    setAttachMenuOpen(false);
    setAttachmentError('');
    try {
      const picked = await pickDocumentFile();
      if (picked) setAttachment(picked);
    } catch (error) {
      setAttachmentError(error instanceof Error ? error.message : 'Не удалось выбрать документ.');
    }
  };

  return (
    <View style={styles.wrapper}>
      {/* Quick symbol chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.symbolsRow}
        keyboardShouldPersistTaps="handled"
      >
        {symbols.map(sym => (
          <Pressable
            key={sym}
            onPress={() => handleInsertSymbol(sym)}
            style={({ pressed }) => [
              styles.symbolChip,
              pressed && styles.chipPressed,
            ]}
          >
            <Text style={styles.symbolText}>{sym}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Attachment menu */}
      {attachMenuOpen ? (
        <View style={styles.attachMenu}>
          <Pressable style={styles.attachOption} onPress={handleAttachCamera}>
            <Ionicons name="camera-outline" size={16} color={colors.blueText} />
            <Text style={styles.attachOptionText}>Камера</Text>
          </Pressable>
          <Pressable style={styles.attachOption} onPress={handleAttachGallery}>
            <Ionicons name="image-outline" size={16} color={colors.primary} />
            <Text style={styles.attachOptionText}>Галерея</Text>
          </Pressable>
          <Pressable style={styles.attachOption} onPress={handleAttachFile}>
            <Ionicons
              name="document-text-outline"
              size={16}
              color={colors.lavenderText}
            />
            <Text style={styles.attachOptionText}>Файл PDF или DOCX</Text>
          </Pressable>
        </View>
      ) : null}
      {attachmentError ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{attachmentError}</Text> : null}

      {/* Staged attachment preview */}
      {attachment ? (
        <View style={styles.stagedRow}>
          {attachment.type === 'image' ? (
            <Image
              source={{ uri: attachment.uri }}
              style={styles.stagedThumb}
            />
          ) : (
            <Ionicons
              name="document-text-outline"
              size={18}
              color={colors.primary}
            />
          )}
          <Text style={styles.stagedName} numberOfLines={1}>
            {attachment.name ?? 'Вложение'}
          </Text>
          <Pressable
            onPress={() => setAttachment(undefined)}
            hitSlop={8}
            style={styles.removeAttachBtn}
          >
            <Ionicons name="close" size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Main input row */}
      <View style={styles.controlsRow}>
        <Pressable
          onPress={() => setAttachMenuOpen(prev => !prev)}
          disabled={disabled || isSending}
          style={({ pressed }) => [
            styles.iconBtn,
            attachMenuOpen && styles.iconBtnActive,
            pressed && styles.chipPressed,
          ]}
          accessibilityLabel="Прикрепить фото или файл"
        >
          <Ionicons
            name={attachMenuOpen ? 'close' : 'attach'}
            size={20}
            color={attachMenuOpen ? colors.primary : colors.textSecondary}
          />
        </Pressable>

        <Pressable
          onPress={onStuck}
          disabled={disabled || isSending || stuckDisabled}
          style={({ pressed }) => [
            styles.stuckBtn,
            (disabled || isSending || stuckDisabled) && styles.btnDisabled,
            pressed && !(disabled || isSending || stuckDisabled) && styles.chipPressed,
          ]}
        >
          <Ionicons
            name="help-buoy-outline"
            size={15}
            color={colors.antiCheatText}
          />
          <Text style={styles.stuckBtnText}>Я в тупике</Text>
        </Pressable>

        <View style={styles.inputBox}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={
              hasTaskCondition
                ? 'Напиши свою мысль или шаг...'
                : 'Введи условие задачи...'
            }
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={2000}
            editable={!disabled}
            style={styles.input}
          />
        </View>

        <Pressable
          onPress={handleSend}
          disabled={!canSend}
          style={({ pressed }) => [
            styles.sendBtn,
            canSend ? styles.sendBtnActive : styles.sendBtnDisabled,
            pressed && canSend && styles.chipPressed,
          ]}
          accessibilityLabel="Отправить сообщение"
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
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  symbolsRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  symbolChip: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  symbolText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  chipPressed: {
    opacity: 0.72,
  },
  attachMenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  attachOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  attachOptionText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  stagedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
  },
  stagedThumb: {
    width: 32,
    height: 32,
    borderRadius: 6,
  },
  stagedName: {
    flex: 1,
    fontSize: 13,
    color: colors.textPrimary,
  },
  removeAttachBtn: {
    padding: 4,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.mintBg,
  },
  stuckBtn: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.sandBg,
  },
  stuckBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.antiCheatText,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  inputBox: {
    flex: 1,
    minHeight: 40,
    maxHeight: 112,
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
    paddingVertical: spacing.sm,
  },
  sendBtn: {
    width: 40,
    height: 40,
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
});
