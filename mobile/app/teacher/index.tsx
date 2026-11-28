import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KrokratMascot } from '../../src/components/KrokratMascot';
import { TeacherTopBar } from '../../src/components/TeacherTopBar';
import { useTeacher } from '../../src/context/TeacherContext';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';
import type { LessonScenario } from '../../src/types/teacher';

function pluralizeBlocks(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'блок';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'блока';
  return 'блоков';
}

function getTotalMinutes(scenario: LessonScenario): number {
  return scenario.blocks.reduce((sum, b) => sum + b.durationMin, 0);
}

export default function TeacherHomeScreen() {
  const router = useRouter();
  const { scenarios, selectScenario, createScenario } = useTeacher();

  const handleOpenScenario = (id: string) => {
    selectScenario(id);
    router.push('/teacher/builder');
  };

  const handleCreateNewLesson = () => {
    createScenario({ title: 'Новое занятие', subject: 'math' });
    router.push('/teacher/builder');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <TeacherTopBar />

        {/* Editorial Headline + Krokrat greeting */}
        <View style={styles.editorialHeader}>
          <View style={styles.editorialTextCol}>
            <Text style={styles.eyebrow}>МАСТЕРСКАЯ ПРЕПОДАВАТЕЛЯ</Text>
            <Text style={styles.heroHeadline}>
              Создавай. Вдохновляй<Text style={styles.headlineDot}>.</Text>
            </Text>
            <Text style={styles.heroSubline}>
              Связывай теорию с практикой.
            </Text>
          </View>
          <KrokratMascot variant="wave" size="card" />
        </View>

        {/* Dark-green Hero Card (#245C44) */}
        <View style={styles.heroCard}>
          <Text style={styles.heroCardEyebrow}>МЕТОДИЧЕСКИЙ ПОМОЩНИК</Text>
          <Text style={styles.heroCardTitle}>
            От конспекта к полноценному занятию
          </Text>
          <Text style={styles.heroCardDesc}>
            Диагностика, теория, практика и проверка понимания.
          </Text>
          <Pressable
            onPress={() => router.push('/teacher/builder')}
            style={({ pressed }) => [
              styles.heroBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.heroBtnText}>Создать занятие</Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.heroButtonText}
            />
          </Pressable>
        </View>

        {/* Tools 2x2 Grid */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Инструменты</Text>
          <View style={styles.tilesGrid}>
            <View style={styles.tilesRow}>
              <Pressable
                onPress={() => router.push('/teacher/builder')}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              >
                <View style={[styles.tileIcon, { backgroundColor: colors.mintBg }]}>
                  <Ionicons
                    name="layers-outline"
                    size={20}
                    color={colors.mintText}
                  />
                </View>
                <Text style={styles.tileTitle}>Конструктор</Text>
                <Text style={styles.tileSub}>Собрать сценарий</Text>
              </Pressable>

              <Pressable
                onPress={() => router.push('/teacher/library')}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              >
                <View style={[styles.tileIcon, { backgroundColor: colors.blueBg }]}>
                  <Ionicons
                    name="folder-open-outline"
                    size={20}
                    color={colors.blueText}
                  />
                </View>
                <Text style={styles.tileTitle}>Библиотека</Text>
                <Text style={styles.tileSub}>Свои материалы</Text>
              </Pressable>
            </View>

            <View style={styles.tilesRow}>
              <Pressable
                onPress={() => router.push('/teacher/assistant')}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              >
                <View
                  style={[styles.tileIcon, { backgroundColor: colors.lavenderBg }]}
                >
                  <Ionicons
                    name="sparkles-outline"
                    size={20}
                    color={colors.lavenderText}
                  />
                </View>
                <Text style={styles.tileTitle}>Методический ИИ</Text>
                <Text style={styles.tileSub}>Улучшить занятие</Text>
              </Pressable>

              <Pressable
                onPress={() => router.push('/teacher/calendar')}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              >
                <View style={[styles.tileIcon, { backgroundColor: colors.sandBg }]}>
                  <Ionicons
                    name="calendar-outline"
                    size={20}
                    color={colors.sandText}
                  />
                </View>
                <Text style={styles.tileTitle}>Планирование</Text>
                <Text style={styles.tileSub}>Личный календарь</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* My Lessons Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderLeft}>
              <Text style={styles.sectionTitle}>Мои занятия</Text>
              <Text style={styles.countBadge}>{scenarios.length}</Text>
            </View>
            <Pressable
              onPress={handleCreateNewLesson}
              hitSlop={8}
              style={({ pressed }) => [
                styles.newBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="add" size={15} color={colors.primary} />
              <Text style={styles.newBtnText}>Новое</Text>
            </Pressable>
          </View>

          <View style={styles.list}>
            {scenarios.map(item => {
              const meta = SUBJECT_META[item.subject];
              const totalMin = getTotalMinutes(item);
              const isSaved = item.status === 'saved';

              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleOpenScenario(item.id)}
                  style={({ pressed }) => [
                    styles.scenarioCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.scenarioIcon,
                      { backgroundColor: meta.muted },
                    ]}
                  >
                    <Ionicons
                      name={
                        meta.icon as React.ComponentProps<
                          typeof Ionicons
                        >['name']
                      }
                      size={18}
                      color={meta.accent}
                    />
                  </View>

                  <View style={styles.scenarioBody}>
                    <View style={styles.scenarioTopRow}>
                      <Text style={styles.scenarioTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor: isSaved
                              ? colors.mintBg
                              : colors.sandBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            {
                              color: isSaved
                                ? colors.mintText
                                : colors.sandText,
                            },
                          ]}
                        >
                          {isSaved ? 'Сохранено' : 'Черновик'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.scenarioMeta}>
                      {meta.label} · {totalMin} мин · {item.blocks.length}{' '}
                      {pluralizeBlocks(item.blocks.length)}
                    </Text>
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.textMuted}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Soft Lavender Info Banner */}
        <View style={styles.infoBanner}>
          <Ionicons
            name="shield-checkmark-outline"
            size={18}
            color={colors.lavenderText}
          />
          <Text style={styles.infoBannerText}>
            Методическая мастерская работает независимо от студенческих аккаунтов.
          </Text>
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  editorialHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  editorialTextCol: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textEyebrow,
    letterSpacing: 0.9,
  },
  heroHeadline: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -1,
    lineHeight: 36,
  },
  headlineDot: {
    color: colors.progressFill,
  },
  heroSubline: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  heroCard: {
    backgroundColor: colors.heroBg,
    borderRadius: radii.hero,
    padding: spacing.xl,
    gap: spacing.md,
  },
  heroCardEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.heroTextMuted,
    letterSpacing: 0.9,
  },
  heroCardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  heroCardDesc: {
    fontSize: 14,
    color: colors.heroTextMuted,
    lineHeight: 20,
  },
  heroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.heroButtonBg,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  heroBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.heroButtonText,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  countBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    backgroundColor: colors.elevated,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.softButton,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  newBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  tilesGrid: {
    gap: spacing.md,
  },
  tilesRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  tileTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tileSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing.sm,
  },
  scenarioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  scenarioIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scenarioBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  scenarioTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  scenarioTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statusPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scenarioMeta: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.lavenderBg,
    borderRadius: radii.card,
    padding: spacing.lg,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    color: colors.lavenderText,
  },
  pressed: {
    opacity: 0.78,
  },
});
