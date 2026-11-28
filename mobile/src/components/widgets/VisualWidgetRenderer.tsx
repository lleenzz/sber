import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';
import type { VisualWidget } from '../../types/chat';
import { formatMathString } from '../RichMathText';
import {
  DiagramVisualization,
  GraphVisualization,
  TableVisualization,
} from './BackendVisualizations';
import { InclinedPlaneWidget } from './InclinedPlaneWidget';

interface VisualWidgetRendererProps {
  widget: VisualWidget;
}

const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export function VisualWidgetRenderer({ widget }: VisualWidgetRendererProps) {
  if (widget.type === 'table') {
    return <TableVisualization widget={widget} />;
  }

  if (widget.type === 'diagram') {
    return <DiagramVisualization widget={widget} />;
  }

  if (widget.type === 'graph') {
    return <GraphVisualization widget={widget} />;
  }

  if (widget.type === 'code') {
    const { source, language, focus_line } = widget.data;
    return (
      <View style={styles.card}>
        <Text style={styles.title}>{widget.title || 'Фрагмент кода'}</Text>
        {language ? <Text style={styles.caption}>{language}</Text> : null}
        <ScrollView horizontal>
          <View style={styles.codeBlock}>
            {source.split('\n').map((line, index) => (
              <View key={index} style={[styles.codeRow, focus_line === index + 1 && styles.highlightedLine]}>
                <Text style={styles.lineNumber}>{index + 1}</Text>
                <Text selectable style={styles.codeText}>{line || ' '}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  }

  if (widget.type === 'inclined_plane') {
    return <InclinedPlaneWidget data={widget} />;
  }

  if (widget.type === 'math_step') {
    return (
      <View style={styles.card}>
        <Text style={[styles.title, { color: colors.lavenderText }]}>
          {widget.title}
        </Text>
        <View style={styles.formulaBox}>
          <Text style={styles.formulaText}>
            {formatMathString(widget.expression)}
          </Text>
        </View>
        {widget.hint ? <Text style={styles.caption}>{widget.hint}</Text> : null}
      </View>
    );
  }

  // widget.type === 'array_pointers'
  return (
    <View style={styles.card}>
      <View style={styles.pointerHeader}>
        <Text style={[styles.title, { color: colors.mintText }]}>
          Указатели массива
        </Text>
        <View style={styles.pointerLegend}>
          {widget.left !== undefined ? (
            <Text style={[styles.pointerTag, { color: colors.blueText }]}>
              L={widget.left}
            </Text>
          ) : null}
          {widget.mid !== undefined ? (
            <Text style={[styles.pointerTag, { color: colors.sandText }]}>
              M={widget.mid}
            </Text>
          ) : null}
          {widget.right !== undefined ? (
            <Text style={[styles.pointerTag, { color: colors.mintText }]}>
              R={widget.right}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.arrayRow}>
        {widget.array.map((val, idx) => {
          const isLeft = widget.left === idx;
          const isMid = widget.mid === idx;
          const isRight = widget.right === idx;
          const inWindow =
            widget.left !== undefined &&
            widget.right !== undefined &&
            idx >= widget.left &&
            idx <= widget.right;

          const badges: string[] = [];
          if (isLeft) badges.push('L');
          if (isMid) badges.push('M');
          if (isRight) badges.push('R');

          return (
            <View key={idx} style={styles.cellCol}>
              <Text style={styles.cellIndex}>{idx}</Text>
              <View
                style={[
                  styles.cellBox,
                  inWindow && styles.cellInWindow,
                  isMid && styles.cellMid,
                ]}
              >
                <Text style={styles.cellVal}>{String(val)}</Text>
              </View>
              <Text
                style={[
                  styles.cellPointers,
                  isMid
                    ? { color: colors.sandText }
                    : badges.length > 0
                      ? { color: colors.mintText }
                      : { color: 'transparent' },
                ]}
              >
                {badges.length > 0 ? badges.join('/') : '.'}
              </Text>
            </View>
          );
        })}
      </View>

      {widget.caption ? (
        <Text style={styles.caption}>{widget.caption}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  codeBlock: { backgroundColor: colors.surface, paddingVertical: spacing.xs },
  codeRow: { flexDirection: 'row', paddingVertical: 3, paddingHorizontal: spacing.sm },
  highlightedLine: { backgroundColor: colors.lavenderBg },
  lineNumber: { minWidth: 28, paddingRight: spacing.sm, color: colors.textSecondary, fontFamily: monoFont },
  codeText: { color: colors.textPrimary, fontFamily: monoFont },
  card: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: {
    fontSize: 12,
    fontWeight: '700',
  },
  formulaBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  formulaText: {
    fontFamily: monoFont,
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  pointerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pointerLegend: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pointerTag: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700',
  },
  arrayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  cellCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  cellIndex: {
    fontSize: 10,
    color: colors.textMuted,
    fontFamily: monoFont,
  },
  cellBox: {
    width: '100%',
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellInWindow: {
    backgroundColor: colors.mintBg,
    borderColor: colors.progressFill,
  },
  cellMid: {
    backgroundColor: colors.sandBg,
    borderColor: colors.sandText,
  },
  cellVal: {
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cellPointers: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700',
  },
});
