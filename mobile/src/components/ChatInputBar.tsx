import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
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
import {
  applyMathSymbolInsert,
  MathKeyboardBar,
  type MathSymbolKey,
  type TextSelectionRange,
} from './MathKeyboardBar';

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

export function ChatInputBar({
  subject: _subject,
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
  const [mathBarOpen, setMathBarOpen] = useState(false);
  const [controlledSelection, setControlledSelection] = useState<
    TextSelectionRange | undefined
  >(undefined);

  const inputRef = useRef<TextInput>(null);
  const selectionRef = useRef<TextSelectionRange>({ start: 0, end: 0 });
  const selectionResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const lastRestoredIdRef = useRef<string | null>(null);
  const lastClearedIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (selectionResetTimerRef.current) {
        clearTimeout(selectionResetTimerRef.current);
      }
    };
  }, []);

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
    setText(prev => {
      const shouldClear = prev.trim() === clearDraftOnSuccess.text.trim();
      if (shouldClear) {
        selectionRef.current = { start: 0, end: 0 };
        return '';
      }
      return prev;
    });
    setAttachment(undefined);
  }, [clearDraftOnSuccess]);

  const canSend =
    !disabled && !isSending && (text.trim().length > 0 || Boolean(attachment));

  const handleSelectMathSymbol = (item: MathSymbolKey) => {
    if (disabled) return;
    const { nextText, nextCursor } = applyMathSymbolInsert(
      text,
      selectionRef.current,
      item,
    );
    const nextSel = { start: nextCursor, end: nextCursor };
    selectionRef.current = nextSel;
    setText(nextText);
    setControlledSelection(nextSel);

    if (selectionResetTimerRef.current) {
      clearTimeout(selectionResetTimerRef.current);
    }
    selectionResetTimerRef.current = setTimeout(() => {
      setControlledSelection(undefined);
    }, 50);

    inputRef.current?.focus();
  };

  const handleSend = () => {
    if (!canSend) return;
    const trimmed = text.trim();
    const attached = attachment;
    setText('');
    selectionRef.current = { start: 0, end: 0 };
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
      {/* Compact action bar: fx toggle + "Я в тупике" */}
      <View style={styles.toolbarRow}>
        <Pressable
          onPress={() => setMathBarOpen(prev => !prev)}
          disabled={disabled}
          {...(Platform.OS === 'web'
            ? ({
                onMouseDown: (e: { preventDefault: () => void }) =>
                  e.preventDefault(),
              } as Record<string, unknown>)
            : {})}
          style={({ pressed }) => [
            styles.fxBtn,
            mathBarOpen && styles.fxBtnActive,
            pressed && styles.chipPressed,
          ]}
          accessibilityLabel="Панель математических символов"
        >
          <Text style={[styles.fxBadge, mathBarOpen && styles.fxBadgeActive]}>
            fx
          </Text>
          <Text style={[styles.fxText, mathBarOpen && styles.fxTextActive]}>
            Формулы
          </Text>
        </Pressable>

        <Pressable
          onPress={onStuck}
          disabled={disabled || isSending || stuckDisabled}
          style={({ pressed }) => [
            styles.stuckBtn,
            (disabled || isSending || stuckDisabled) && styles.btnDisabled,
            pressed &&
              !(disabled || isSending || stuckDisabled) &&
              styles.chipPressed,
          ]}
        >
          <Ionicons
            name="help-buoy-outline"
            size={14}
            color={colors.antiCheatText}
          />
          <Text style={styles.stuckBtnText} numberOfLines={1}>
            Я в тупике
          </Text>
        </Pressable>
      </View>

      {/* Collapsible math symbol bar directly above input */}
      <MathKeyboardBar
        visible={mathBarOpen}
        onSelectSymbol={handleSelectMathSymbol}
      />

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
      {attachmentError ? (
        <Text accessibilityRole="alert" style={styles.attachmentErrorText}>
          {attachmentError}
        </Text>
      ) : null}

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

        <View style={styles.inputBox}>
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={next => {
              setText(next);
              if (next.length === 0) {
                selectionRef.current = { start: 0, end: 0 };
              }
            }}
            onSelectionChange={e => {
              selectionRef.current = e.nativeEvent.selection;
            }}
            selection={controlledSelection}
            placeholder={
              hasTaskCondition
                ? 'Напиши свою мысль или шаг...'
                : 'Введи условие задачи...'
            }
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={2000}
            editable={!disabled}
            textAlignVertical="center"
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
    paddingTop: spacing.xs + 2,
    paddingBottom: spacing.sm,
    gap: spacing.xs + 2,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  fxBtn: {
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
  fxBtnActive: {
    backgroundColor: colors.brandLavenderSurface,
    borderColor: colors.brandLavender,
  },
  fxBadge: {
    fontSize: 12,
    fontWeight: '800',
    fontStyle: 'italic',
    color: colors.brandPurple,
  },
  fxBadgeActive: {
    color: colors.brandPurpleDark,
  },
  fxText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  fxTextActive: {
    color: colors.brandPurpleDark,
  },
  chipPressed: {
    opacity: 0.72,
  },
  attachMenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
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
  attachmentErrorText: {
    marginHorizontal: spacing.md,
    fontSize: 12,
    fontWeight: '600',
    color: colors.danger,
  },
  stagedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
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
    flexShrink: 1,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.sandBg,
    flexShrink: 1,
  },
  stuckBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.antiCheatText,
    flexShrink: 1,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  inputBox: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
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
