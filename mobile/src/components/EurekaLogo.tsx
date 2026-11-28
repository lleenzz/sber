import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { colors, spacing } from '../theme/tokens';

const PETAL_PATH = 'M12 2.4 C14.3 5.1 14.3 8.7 12 10.8 C9.7 8.7 9.7 5.1 12 2.4 Z';

export function EurekaLogo() {
  return (
    <View style={styles.row}>
      <View style={styles.mark}>
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <G transform="rotate(45 12 12)">
            <Path d={PETAL_PATH} fill={colors.brandPurple} />
          </G>
          <G transform="rotate(135 12 12)">
            <Path d={PETAL_PATH} fill={colors.brandLavender} />
          </G>
          <G transform="rotate(225 12 12)">
            <Path d={PETAL_PATH} fill={colors.brandPurple} />
          </G>
          <G transform="rotate(315 12 12)">
            <Path d={PETAL_PATH} fill={colors.brandLavender} />
          </G>
        </Svg>
      </View>
      <Text style={styles.wordmark}>СоЗнание</Text>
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
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.brandLavenderSurface,
    borderWidth: 1,
    borderColor: '#E2D8FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    fontSize: 21,
    fontWeight: '800',
    color: colors.brandPurpleDark,
    letterSpacing: -0.6,
  },
});
