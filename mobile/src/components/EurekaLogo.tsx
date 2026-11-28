import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme/tokens';

export function EurekaLogo() {
  return (
    <View style={styles.row}>
      <View style={styles.mark}>
        <Text style={styles.asterisk}>*</Text>
      </View>
      <Text style={styles.wordmark}>
        эврика<Text style={styles.dot}>.</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  asterisk: {
    color: colors.onPrimary,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
    marginTop: 3,
  },
  wordmark: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -1,
  },
  dot: {
    color: colors.progressFill,
  },
});
