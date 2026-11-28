import React from 'react';
import { Platform, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { colors } from '../theme/tokens';

interface RichMathTextProps {
  text: string;
  style?: StyleProp<TextStyle>;
  codeColor?: string;
}

const REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\alpha/g, 'α'],
  [/\\beta/g, 'β'],
  [/\\gamma/g, 'γ'],
  [/\\mu/g, 'μ'],
  [/\\theta/g, 'θ'],
  [/\\pi/g, 'π'],
  [/\\Delta/g, 'Δ'],
  [/\\delta/g, 'δ'],
  [/\\int/g, '∫'],
  [/\\infty/g, '∞'],
  [/\\le/g, '≤'],
  [/\\ge/g, '≥'],
  [/\\ne/g, '≠'],
  [/\\cdot/g, '·'],
  [/\\times/g, '×'],
  [/\\sqrt/g, '√'],
  [/\\,/g, ' '],
  [/->/g, '→'],
  [/<=/g, '≤'],
  [/>=/g, '≥'],
  [/!=/g, '≠'],
  [/\^2\b/g, '²'],
  [/\^3\b/g, '³'],
  [/\^n\b/g, 'ⁿ'],
];

export function formatMathString(input: string): string {
  let out = input;
  for (const [pattern, replacement] of REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function RichMathText({
  text,
  style,
  codeColor = colors.physics,
}: RichMathTextProps) {
  const formatted = formatMathString(text);
  const parts = formatted.split(/(`[^`]+`|\$[^$]+\$)/g);

  return (
    <Text style={[styles.base, style]}>
      {parts.map((part, index) => {
        if (
          (part.startsWith('`') && part.endsWith('`') && part.length >= 2) ||
          (part.startsWith('$') && part.endsWith('$') && part.length >= 2)
        ) {
          const inner = part.slice(1, -1);
          return (
            <Text key={index} style={[styles.inlineCode, { color: codeColor }]}>
              {` ${inner} `}
            </Text>
          );
        }
        return <Text key={index}>{part}</Text>;
      })}
    </Text>
  );
}

const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const styles = StyleSheet.create({
  base: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  inlineCode: {
    fontFamily: monoFont,
    fontSize: 13.5,
    backgroundColor: colors.elevated,
    fontWeight: '600',
  },
});
