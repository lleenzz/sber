import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';

export interface TextSelectionRange {
  start: number;
  end: number;
}

export interface MathSymbolKey {
  id: string;
  label: string;
  insert: string;
  /** Cursor offset from insertion start when no text is selected */
  cursorOffset?: number;
  /** Wrap selected text between prefix and suffix when selection is non-empty */
  wrapPrefix?: string;
  wrapSuffix?: string;
}

export const MATH_KEYBOARD_KEYS: MathSymbolKey[] = [
  { id: 'sq', label: '²', insert: '²' },
  { id: 'cb', label: '³', insert: '³' },
  { id: 'pow', label: '^', insert: '^' },
  {
    id: 'sqrt',
    label: '√()',
    insert: '√()',
    cursorOffset: 2,
    wrapPrefix: '√(',
    wrapSuffix: ')',
  },
  {
    id: 'frac',
    label: 'a/b',
    insert: '\\frac{}{}',
    cursorOffset: 6,
    wrapPrefix: '\\frac{',
    wrapSuffix: '}{}',
  },
  {
    id: 'parens',
    label: '()',
    insert: '()',
    cursorOffset: 1,
    wrapPrefix: '(',
    wrapSuffix: ')',
  },
  { id: 'pi', label: 'π', insert: 'π' },
  { id: 'pm', label: '±', insert: '±' },
  { id: 'cdot', label: '·', insert: '·' },
  { id: 'le', label: '≤', insert: '≤' },
  { id: 'ge', label: '≥', insert: '≥' },
  { id: 'ne', label: '≠', insert: '≠' },
  { id: 'approx', label: '≈', insert: '≈' },
  { id: 'arrow', label: '→', insert: '→' },
  { id: 'infty', label: '∞', insert: '∞' },
  { id: 'delta', label: 'Δ', insert: 'Δ' },
  { id: 'alpha', label: 'α', insert: 'α' },
  { id: 'beta', label: 'β', insert: 'β' },
  { id: 'sum', label: '∑', insert: '∑' },
];

/**
 * Inserts a math symbol or template at the current cursor/selection and returns
 * the updated text and target cursor position.
 */
export function applyMathSymbolInsert(
  currentText: string,
  selection: TextSelectionRange,
  keyItem: MathSymbolKey,
): { nextText: string; nextCursor: number } {
  const safeStart = Math.max(0, Math.min(selection.start, currentText.length));
  const safeEnd = Math.max(safeStart, Math.min(selection.end, currentText.length));
  const before = currentText.slice(0, safeStart);
  const selected = currentText.slice(safeStart, safeEnd);
  const after = currentText.slice(safeEnd);

  if (selected.length > 0 && keyItem.wrapPrefix !== undefined) {
    const suffix = keyItem.wrapSuffix ?? '';
    const inserted = `${keyItem.wrapPrefix}${selected}${suffix}`;
    const nextText = `${before}${inserted}${after}`;
    // For fraction with selected numerator, land cursor inside denominator braces
    const cursorPos =
      keyItem.id === 'frac'
        ? safeStart + keyItem.wrapPrefix.length + selected.length + 2
        : safeStart + inserted.length;
    return { nextText, nextCursor: cursorPos };
  }

  const nextText = `${before}${keyItem.insert}${after}`;
  const offset = keyItem.cursorOffset ?? keyItem.insert.length;
  return { nextText, nextCursor: safeStart + offset };
}

interface MathKeyboardBarProps {
  visible: boolean;
  onSelectSymbol: (item: MathSymbolKey) => void;
}

export function MathKeyboardBar({
  visible,
  onSelectSymbol,
}: MathKeyboardBarProps) {
  if (!visible) return null;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        keyboardShouldPersistTaps="always"
      >
        {MATH_KEYBOARD_KEYS.map(item => {
          const isTemplate =
            item.id === 'sqrt' || item.id === 'frac' || item.id === 'parens';
          return (
            <Pressable
              key={item.id}
              onPress={() => onSelectSymbol(item)}
              {...(Platform.OS === 'web'
                ? ({
                    onMouseDown: (e: { preventDefault: () => void }) =>
                      e.preventDefault(),
                  } as Record<string, unknown>)
                : {})}
              style={({ pressed }) => [
                styles.keyBtn,
                isTemplate && styles.keyBtnTemplate,
                pressed && styles.keyPressed,
              ]}
              accessibilityLabel={`Вставить ${item.label}`}
            >
              <Text
                style={[
                  styles.keyText,
                  isTemplate && styles.keyTextTemplate,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
    paddingVertical: spacing.xs + 2,
  },
  row: {
    paddingHorizontal: spacing.md,
    gap: spacing.xs + 2,
    alignItems: 'center',
  },
  keyBtn: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBtnTemplate: {
    backgroundColor: colors.brandLavenderSurface,
    borderColor: '#DFD5F7',
  },
  keyPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.96 }],
  },
  keyText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  keyTextTemplate: {
    fontSize: 13,
    color: colors.brandPurpleDark,
  },
});
