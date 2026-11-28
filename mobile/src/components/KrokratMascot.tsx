import React from 'react';
import {
  Image,
  type ImageSourcePropType,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { colors, radii } from '../theme/tokens';

export type KrokratVariant = 'wave' | 'celebrate' | 'think';
export type KrokratSize = 'avatar' | 'card' | 'hero';

interface KrokratMascotProps {
  variant: KrokratVariant;
  size?: KrokratSize;
  pixelSize?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const MASCOT_ASSETS: Record<
  KrokratVariant,
  { source: ImageSourcePropType; isTransparentPng: boolean }
> = {
  wave: {
    source: require('../../assets/mascot/krokrat-wave.jpg'),
    isTransparentPng: false,
  },
  celebrate: {
    source: require('../../assets/mascot/krokrat-celebrate.jpg'),
    isTransparentPng: false,
  },
  think: {
    source: require('../../assets/mascot/krokrat-think.jpg'),
    isTransparentPng: false,
  },
};

const SIZE_MAP: Record<KrokratSize, number> = {
  avatar: 30,
  card: 76,
  hero: 84,
};

/**
 * Renders the Krokrat mascot with framing matched to each asset background.
 */
export function KrokratMascot({
  variant,
  size = 'card',
  pixelSize,
  style,
  accessibilityLabel = 'Крократ',
}: KrokratMascotProps) {
  const dimension = pixelSize ?? SIZE_MAP[size];
  const asset = MASCOT_ASSETS[variant];

  if (variant === 'think') {
    const borderRadius = size === 'avatar' ? 999 : radii.card;
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.thinkWrap,
          {
            width: dimension,
            height: dimension,
            borderRadius,
          },
          style,
        ]}
      >
        <Image
          source={asset.source}
          style={styles.fullImage}
          resizeMode="cover"
        />
      </View>
    );
  }

  if (asset.isTransparentPng) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={[{ width: dimension, height: dimension }, style]}
      >
        <Image
          source={asset.source}
          style={styles.fullImage}
          resizeMode="contain"
        />
      </View>
    );
  }

  const frameRadius =
    size === 'avatar' ? 999 : size === 'card' ? radii.card : radii.lg;
  const innerPad = size === 'avatar' ? 2 : 5;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.framedWrap,
        {
          width: dimension,
          height: dimension,
          borderRadius: frameRadius,
          padding: innerPad,
        },
        style,
      ]}
    >
      <Image
        source={asset.source}
        style={styles.fullImage}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  thinkWrap: {
    overflow: 'hidden',
    backgroundColor: colors.brandLavenderSurface,
    borderWidth: 1.5,
    borderColor: colors.brandLavender,
  },
  framedWrap: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
});
