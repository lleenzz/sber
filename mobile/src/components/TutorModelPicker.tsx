import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import type { TutorModel } from '../types/chat';

const choices: { value: TutorModel | null; label: string }[] = [
  { value: null, label: 'Авто' },
  { value: 'GigaChat-2', label: 'GigaChat 2 Lite' },
  { value: 'GigaChat-2-Pro', label: 'GigaChat 2 Pro' },
  { value: 'GigaChat-2-Max', label: 'GigaChat 2 Max' },
  { value: 'GigaChat-3-Ultra', label: 'GigaChat 3 Ultra' },
];

export function TutorModelPicker({ model, disabled, onChange }: {
  model?: TutorModel | null;
  disabled?: boolean;
  onChange: (model: TutorModel | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = model ?? null;
  const label = choices.find(choice => choice.value === selected)?.label ?? choices[0].label;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={styles.trigger}
      >
        <Text style={styles.label}>Модель ответа · {label}</Text>
        <Ionicons name="chevron-down" size={14} color={colors.primary} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.panel} accessibilityViewIsModal>
            <Text style={styles.heading}>Модель GigaChat</Text>
            {choices.map(choice => (
              <Pressable
                key={choice.label}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected === choice.value }}
                style={styles.option}
                onPress={() => {
                  onChange(choice.value);
                  setOpen(false);
                }}
              >
                <Text style={styles.label}>{choice.label}</Text>
                {selected === choice.value ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" style={styles.option} onPress={() => setOpen(false)}>
              <Text style={styles.label}>Закрыть</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    alignSelf: 'flex-start', alignItems: 'center', flexDirection: 'row', gap: spacing.xs,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, backgroundColor: colors.softButton,
    borderRadius: radii.md,
  },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0006', padding: spacing.lg },
  panel: { width: '100%', maxWidth: 360, padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.surface },
  heading: { color: colors.textPrimary, fontSize: 18, fontWeight: '700', margin: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: spacing.sm },
  label: { color: colors.primary, fontWeight: '600' },
});
