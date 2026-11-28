import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KrokratMascot } from '../../src/components/KrokratMascot';
import { RichMathText } from '../../src/components/RichMathText';
import { useChats } from '../../src/context/ChatsContext';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { getChat } = useChats();

  const session = id ? getChat(id) : undefined;

  if (!session || !session.summary) {
    return (
      <SafeAreaView style={styles.emptyContainer} edges={['top', 'bottom']}>
        <Ionicons name="document-outline" size={36} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>Сводка разбора пока недоступна</Text>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.replace('/')}
        >
          <Text style={styles.primaryBtnText}>На главную</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const { summary } = session;
  const meta = SUBJECT_META[session.subject];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Success Hero */}
        <View style={styles.heroCard}>
          <KrokratMascot
            variant="celebrate"
            size="hero"
            style={styles.heroMascot}
          />
          <View style={styles.subjectPill}>
            <Text style={styles.subjectPillText}>{meta.label}</Text>
          </View>
          <Text style={styles.heroTitle}>Задача разобрана!</Text>
          <Text style={styles.heroSubtitle}>{session.title}</Text>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.mintText }]}>
              {summary.totalSteps}/{summary.totalSteps}
            </Text>
            <Text style={styles.statLabel}>Шагов пройдено</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.sandText }]}>
              {summary.antiCheatCount}
            </Text>
            <Text style={styles.statLabel}>Запросов ответа</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.blueText }]}>
              {summary.stuckCount}
            </Text>
            <Text style={styles.statLabel}>Упрощений</Text>
          </View>
        </View>

        {/* Student Conclusion */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="bulb-outline" size={18} color={meta.accent} />
            <Text style={styles.cardTitle}>Твой итоговый вывод</Text>
          </View>
          <RichMathText
            text={summary.studentConclusion}
            codeColor={meta.accent}
          />
        </View>

        {/* Resolved Mistakes */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color={colors.primary}
            />
            <Text style={styles.cardTitle}>Что закрепили в диалоге</Text>
          </View>
          <View style={styles.bullets}>
            {summary.resolvedMistakes.map((item, idx) => (
              <View key={idx} style={styles.bulletRow}>
                <View style={styles.bulletDot} />
                <Text style={styles.bulletText}>{item}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            onPress={() => router.replace('/')}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="home-outline" size={18} color={colors.onPrimary} />
            <Text style={styles.primaryBtnText}>На главную</Text>
          </Pressable>

          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.secondaryBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryBtnText}>Посмотреть диалог</Text>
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
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  heroCard: {
    backgroundColor: colors.heroBg,
    borderRadius: radii.hero,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  heroMascot: {
    marginBottom: spacing.xs,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  subjectPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  subjectPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.heroText,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.heroText,
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 14,
    color: colors.heroTextMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  bullets: {
    gap: spacing.sm,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.progressFill,
    marginTop: 7,
  },
  bulletText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  primaryBtnText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  secondaryBtnText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
});
