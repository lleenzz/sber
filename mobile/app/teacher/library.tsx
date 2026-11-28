import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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

export default function TeacherLibraryScreen() {
  const router = useRouter();
  const {
    scenarios,
    materials,
    selectScenario,
    deleteScenario,
    createScenarioFromMaterial,
  } = useTeacher();

  const handleOpenScenario = (scenario: LessonScenario) => {
    selectScenario(scenario.id);
    router.push('/teacher/constructor');
  };

  const handleDeleteScenario = (scenario: LessonScenario) => {
    if (Platform.OS === 'web') {
      deleteScenario(scenario.id);
      return;
    }
    Alert.alert(
      'Удалить сценарий?',
      `Сценарий «${scenario.title}» будет удалён из библиотеки.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => deleteScenario(scenario.id),
        },
      ],
    );
  };

  const handleCreateFromMaterial = (materialId: string) => {
    const created = createScenarioFromMaterial(materialId);
    if (created) {
      router.push('/teacher/constructor');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Библиотека</Text>
          <Text style={styles.screenSubtitle}>
            Сценарии занятий и опорные материалы.
          </Text>
        </View>

        {/* My Scenarios Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Мои занятия</Text>
            <Text style={styles.countBadge}>{scenarios.length}</Text>
          </View>

          <View style={styles.list}>
            {scenarios.map(item => {
              const meta = SUBJECT_META[item.subject];
              const totalMin = item.blocks.reduce(
                (sum, b) => sum + b.durationMin,
                0,
              );
              const isSaved = item.status === 'saved';

              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleOpenScenario(item)}
                  style={({ pressed }) => [
                    styles.card,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.scenarioTop}>
                    <View
                      style={[
                        styles.iconBox,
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

                    <View style={styles.scenarioInfo}>
                      <Text style={styles.scenarioTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.scenarioMeta}>
                        {meta.label} · {totalMin} мин · {item.blocks.length}{' '}
                        {pluralizeBlocks(item.blocks.length)}
                      </Text>
                    </View>

                    {scenarios.length > 1 ? (
                      <Pressable
                        onPress={() => handleDeleteScenario(item)}
                        hitSlop={8}
                        style={styles.deleteIconBtn}
                        accessibilityLabel="Удалить сценарий"
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color={colors.textMuted}
                        />
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.scenarioFooter}>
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
                          styles.statusText,
                          {
                            color: isSaved ? colors.mintText : colors.sandText,
                          },
                        ]}
                      >
                        {isSaved ? 'Сохранено' : 'Редактируемый сценарий'}
                      </Text>
                    </View>

                    <Text style={styles.openLink}>Открыть в конструкторе →</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Materials Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Материалы</Text>
            <Text style={styles.countBadge}>{materials.length}</Text>
          </View>

          <View style={styles.list}>
            {materials.map(mat => {
              const meta = SUBJECT_META[mat.subject];
              return (
                <View key={mat.id} style={styles.card}>
                  <View style={styles.scenarioTop}>
                    <View
                      style={[
                        styles.iconBox,
                        { backgroundColor: meta.muted },
                      ]}
                    >
                      <Ionicons
                        name="document-text-outline"
                        size={18}
                        color={meta.accent}
                      />
                    </View>

                    <View style={styles.scenarioInfo}>
                      <Text style={styles.scenarioTitle}>{mat.title}</Text>
                      <Text style={styles.scenarioMeta}>
                        {meta.label} · {mat.sizeLabel}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.materialDesc}>{mat.description}</Text>

                  <Pressable
                    onPress={() => handleCreateFromMaterial(mat.id)}
                    style={({ pressed }) => [
                      styles.materialBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="layers-outline"
                      size={16}
                      color={colors.primary}
                    />
                    <Text style={styles.materialBtnText}>
                      Создать занятие на основе материала
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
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
  headerBlock: {
    gap: spacing.xs,
  },
  screenTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.7,
  },
  screenSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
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
  list: {
    gap: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  scenarioTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scenarioInfo: {
    flex: 1,
    gap: 2,
  },
  scenarioTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scenarioMeta: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  deleteIconBtn: {
    padding: spacing.xs,
  },
  scenarioFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statusPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  openLink: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  materialDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  materialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  materialBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  pressed: {
    opacity: 0.78,
  },
});
