import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SUBJECT_META, colors, radii, spacing } from '../theme/tokens';
import type { MessageAttachment, SubjectId } from '../types/chat';
import { RichMathText } from './RichMathText';

interface TaskConditionModalProps {
  visible: boolean;
  onClose: () => void;
  subject: SubjectId;
  taskCondition: string | null;
  taskAttachment?: MessageAttachment;
}

export function TaskConditionModal({
  visible,
  onClose,
  subject,
  taskCondition,
  taskAttachment,
}: TaskConditionModalProps) {
  const subjectMeta = SUBJECT_META[subject];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View
              style={[
                styles.subjectBadge,
                { backgroundColor: subjectMeta.muted },
              ]}
            >
              <Text style={[styles.subjectText, { color: subjectMeta.accent }]}>
                {subjectMeta.label}
              </Text>
            </View>
            <Text style={styles.title}>Условие задачи</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
          >
            {taskCondition ? (
              <RichMathText text={taskCondition} codeColor={subjectMeta.accent} />
            ) : (
              <Text style={styles.emptyText}>
                Условие ещё не задано. Напиши текст задачи или прикрепи фото в
                чате — оно закрепится здесь.
              </Text>
            )}

            {taskAttachment ? (
              taskAttachment.type === 'image' ? (
                <Image
                  source={{ uri: taskAttachment.uri }}
                  style={styles.image}
                  resizeMode="contain"
                />
              ) : (
                <View style={styles.fileCard}>
                  <Ionicons
                    name="document-text-outline"
                    size={20}
                    color={colors.primary}
                  />
                  <Text style={styles.fileName}>
                    {taskAttachment.name ?? 'Прикреплённый файл'}
                  </Text>
                </View>
              )
            ) : null}
          </ScrollView>

          <Pressable style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>Понятно</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 53, 44, 0.38)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxHeight: '80%',
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  subjectBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  subjectText: {
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  bodyScroll: {
    maxHeight: 360,
  },
  bodyContent: {
    gap: spacing.md,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  image: {
    width: '100%',
    height: 220,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceSubtle,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fileName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
  },
  doneBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  doneBtnText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
});
