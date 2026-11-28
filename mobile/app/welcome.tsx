import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EurekaLogo } from '../src/components/EurekaLogo';
import { useRole } from '../src/context/RoleContext';
import { colors, radii, spacing } from '../src/theme/tokens';

const FEATURE_BADGES = [
  'Математика · Физика · Информатика',
  'Сократовский диалог',
  'Мастерская преподавателя',
];

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { completeOnboarding } = useRole();
  const [submittingRole, setSubmittingRole] = useState<'student' | 'teacher' | null>(
    null,
  );

  const handleEnter = async (targetRole: 'student' | 'teacher') => {
    if (submittingRole) return;
    setSubmittingRole(targetRole);
    try {
      await completeOnboarding(targetRole);
      router.replace(targetRole === 'student' ? '/(tabs)' : '/teacher');
    } finally {
      setSubmittingRole(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm,
          },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Top Logo */}
        <View style={styles.logoHeader}>
          <EurekaLogo />
        </View>

        {/* Center Hero Block */}
        <View style={styles.heroCenter}>
          <View style={styles.haloOuter}>
            <View style={styles.mascotCard}>
              <Image
                source={require('../assets/mascot/krokrat-idea.png')}
                style={styles.mascotImage}
                resizeMode="cover"
                accessibilityLabel="Крократ с лампочкой идеи"
              />
            </View>
          </View>

          <View style={styles.copyBlock}>
            <Text style={styles.title}>Понимай, а не списывай</Text>
            <Text style={styles.subtitle}>
              Крократ ведёт к решению наводящими вопросами — шаг за шагом, с
              графиками и разбором ошибок
            </Text>
          </View>

          <View style={styles.badgesWrap}>
            {FEATURE_BADGES.map(label => (
              <View key={label} style={styles.badgePill}>
                <Text style={styles.badgeText}>{label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Bottom Entry Actions */}
        <View style={styles.actionsCol}>
          <Pressable
            onPress={() => void handleEnter('student')}
            disabled={submittingRole !== null}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressed,
            ]}
          >
            {submittingRole === 'student' ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons
                  name="school-outline"
                  size={19}
                  color={colors.onPrimary}
                />
                <Text style={styles.primaryBtnText}>
                  Я студент — начать разбор
                </Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={() => void handleEnter('teacher')}
            disabled={submittingRole !== null}
            style={({ pressed }) => [
              styles.secondaryBtn,
              pressed && styles.pressed,
            ]}
          >
            {submittingRole === 'teacher' ? (
              <ActivityIndicator size="small" color={colors.brandPurpleDark} />
            ) : (
              <>
                <Ionicons
                  name="easel-outline"
                  size={19}
                  color={colors.brandPurpleDark}
                />
                <Text style={styles.secondaryBtnText}>
                  Я преподаватель — в мастерскую
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  logoHeader: {
    alignItems: 'center',
    paddingTop: spacing.xs,
  },
  heroCenter: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  haloOuter: {
    padding: 12,
    borderRadius: 34,
    backgroundColor: colors.brandLavenderSurface,
    borderWidth: 1,
    borderColor: '#E4DAFB',
    ...Platform.select({
      ios: {
        shadowColor: colors.brandPurpleDark,
        shadowOpacity: 0.12,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      },
      android: {
        elevation: 4,
      },
      default: {},
    }),
  },
  mascotCard: {
    width: 164,
    height: 164,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.brandLavender,
  },
  mascotImage: {
    width: '100%',
    height: '100%',
  },
  copyBlock: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  title: {
    fontSize: 27,
    fontWeight: '800',
    color: colors.brandPurpleDark,
    textAlign: 'center',
    letterSpacing: -0.7,
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 340,
  },
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  badgePill: {
    backgroundColor: colors.brandLavenderSurface,
    borderWidth: 1,
    borderColor: '#DFD4F8',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brandPurpleDark,
  },
  actionsCol: {
    gap: spacing.sm + 2,
    width: '100%',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.card,
    paddingVertical: 15,
    paddingHorizontal: spacing.lg,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.onPrimary,
    flexShrink: 1,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#DDD5F2',
    borderRadius: radii.card,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.brandPurpleDark,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.82,
  },
});
