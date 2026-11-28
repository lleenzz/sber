import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BLOCK_CATEGORY_META,
  useTeacher,
} from '../../src/context/TeacherContext';
import { SUBJECT_META, SUBJECT_ORDER, colors, radii, spacing } from '../../src/theme/tokens';
import type { SubjectId } from '../../src/types/chat';
import type { LessonBlock, LessonBlockCategory } from '../../src/types/teacher';

const SUBJECTS: SubjectId[] = SUBJECT_ORDER;
const CATEGORIES: LessonBlockCategory[] = [
  'diagnostic',
  'theory',
  'socratic',
  'experiment',
  'practice',
  'check',
  'extra',
];

function pluralizeMinutes(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'минута';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return 'минуты';
  }
  return 'минут';
}

function pluralizeBlocks(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'блок';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'блока';
  return 'блоков';
}

export default function TeacherConstructorScreen() {
  const router = useRouter();
  const {
    scenarios,
    activeScenario,
    selectScenario,
    createScenario,
    updateScenarioTitle,
    updateScenarioSubject,
    addBlockToScenario,
    updateBlockInScenario,
    deleteBlockFromScenario,
    moveBlockInScenario,
    saveScenario,
  } = useTeacher();

  const [editingBlock, setEditingBlock] = useState<LessonBlock | null>(null);
  const [blockTitleInput, setBlockTitleInput] = useState('');
  const [blockDurationInput, setBlockDurationInput] = useState('10');
  const [blockCategoryInput, setBlockCategoryInput] =
    useState<LessonBlockCategory>('practice');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const totalMinutes = useMemo(
    () => activeScenario.blocks.reduce((sum, b) => sum + b.durationMin, 0),
    [activeScenario.blocks],
  );

  const methodologicalTip = useMemo(() => {
    const categories = new Set(activeScenario.blocks.map(b => b.category));
    if (!categories.has('diagnostic')) {
      return 'Добавьте короткую входную диагностику (5 мин), чтобы в начале занятия выявить базовые пробелы группы.';
    }
    if (!categories.has('experiment')) {
      return 'Попробуйте включить небольшой интерактивный эксперимент или проверку гипотез перед самостоятельной практикой.';
    }
    if (!categories.has('socratic')) {
      return 'Добавьте блок сократовского диалога: 2–3 наводящих вопроса помогут аудитории самостоятельно вывести правило.';
    }
    return 'Отличный баланс теории, сократовского диалога и практики. Проверьте, хватает ли времени на финальный контроль понимания.';
  }, [activeScenario.blocks]);

  const timelineRows = useMemo(() => {
    let cursor = 0;
    return activeScenario.blocks.map((block, index) => {
      const start = cursor;
      const end = cursor + block.durationMin;
      cursor = end;
      return {
        ...block,
        index: index + 1,
        rangeLabel: `${String(start).padStart(2, '0')}–${String(end).padStart(2, '0')} мин`,
      };
    });
  }, [activeScenario.blocks]);

  const openEditBlockModal = (block: LessonBlock) => {
    setEditingBlock(block);
    setBlockTitleInput(block.title);
    setBlockDurationInput(String(block.durationMin));
    setBlockCategoryInput(block.category);
  };

  const handleApplyBlockEdit = () => {
    if (!editingBlock) return;
    const parsedDuration = parseInt(blockDurationInput, 10);
    const safeDuration = Number.isFinite(parsedDuration)
      ? Math.max(1, Math.min(90, parsedDuration))
      : editingBlock.durationMin;

    updateBlockInScenario(activeScenario.id, editingBlock.id, {
      title: blockTitleInput.trim() || editingBlock.title,
      durationMin: safeDuration,
      category: blockCategoryInput,
    });
    setEditingBlock(null);
  };

  const handleDeleteBlock = () => {
    if (!editingBlock) return;
    deleteBlockFromScenario(activeScenario.id, editingBlock.id);
    setEditingBlock(null);
  };

  const handleAddPracticalBlock = () => {
    addBlockToScenario(activeScenario.id, {
      title: 'Практический блок',
      durationMin: 10,
      category: 'practice',
    });
  };

  const handleSave = () => {
    saveScenario(activeScenario.id);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSharePlan = async () => {
    const subjectLabel = SUBJECT_META[activeScenario.subject].label;
    const lines = [
      `СоЗнание · План занятия: ${activeScenario.title}`,
      `Предмет: ${subjectLabel} · ${totalMinutes} ${pluralizeMinutes(totalMinutes)}`,
      '',
      ...timelineRows.map(
        row => `${row.index}. [${row.rangeLabel}] ${row.title} (${row.durationMin} мин)`,
      ),
    ];
    try {
      await Share.share({
        title: activeScenario.title,
        message: lines.join('\n'),
      });
    } catch {
      // Ignore cancelled share
    }
  };

  const isSaved = activeScenario.status === 'saved';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerBlock}>
          <View style={styles.headerTopRow}>
            <Text style={styles.screenTitle}>Конструктор</Text>
            <Pressable
              onPress={() => {
                createScenario({ title: 'Новое занятие', subject: 'math' });
              }}
              style={({ pressed }) => [
                styles.newScenarioBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="add" size={16} color={colors.primary} />
              <Text style={styles.newScenarioBtnText}>Новый сценарий</Text>
            </Pressable>
          </View>
          <Text style={styles.screenSubtitle}>
            Собери структуру занятия по блокам и времени.
          </Text>
        </View>

        {/* Scenario Switcher Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scenariosStrip}
        >
          {scenarios.map(item => {
            const active = item.id === activeScenario.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => selectScenario(item.id)}
                style={[
                  styles.scenarioTab,
                  active && styles.scenarioTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.scenarioTabText,
                    active && styles.scenarioTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {item.title || 'Без названия'}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Title & Summary Card */}
        <View style={styles.card}>
          <View style={styles.cardMetaHeader}>
            <Text style={styles.fieldLabel}>Название занятия</Text>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: isSaved ? colors.mintBg : colors.sandBg },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: isSaved ? colors.mintText : colors.sandText },
                ]}
              >
                {isSaved ? 'Сохранено' : 'Черновик'}
              </Text>
            </View>
          </View>

          <TextInput
            value={activeScenario.title}
            onChangeText={val => updateScenarioTitle(activeScenario.id, val)}
            placeholder="Введите название занятия..."
            placeholderTextColor={colors.textMuted}
            style={styles.titleInput}
          />

          <View style={styles.subjectsRow}>
            {SUBJECTS.map(sub => {
              const meta = SUBJECT_META[sub];
              const selected = activeScenario.subject === sub;
              return (
                <Pressable
                  key={sub}
                  onPress={() => updateScenarioSubject(activeScenario.id, sub)}
                  style={[
                    styles.subjectChip,
                    selected && styles.subjectChipActive,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    style={[
                      styles.subjectChipText,
                      selected && styles.subjectChipTextActive,
                    ]}
                  >
                    {meta.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.summaryRow}>
            <View style={styles.summaryPill}>
              <Ionicons name="time-outline" size={15} color={colors.primary} />
              <Text style={styles.summaryPillText}>
                {totalMinutes} {pluralizeMinutes(totalMinutes)}
              </Text>
            </View>
            <View style={styles.summaryPill}>
              <Ionicons name="layers-outline" size={15} color={colors.primary} />
              <Text style={styles.summaryPillText}>
                {activeScenario.blocks.length}{' '}
                {pluralizeBlocks(activeScenario.blocks.length)}
              </Text>
            </View>
          </View>
        </View>

        {/* Lesson Blocks List */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Структура занятия</Text>

          {activeScenario.blocks.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                Пока нет ни одного блока. Добавьте первый практический блок ниже.
              </Text>
            </View>
          ) : (
            <View style={styles.blocksList}>
              {activeScenario.blocks.map((block, idx) => {
                const catMeta = BLOCK_CATEGORY_META[block.category];
                const isFirst = idx === 0;
                const isLast = idx === activeScenario.blocks.length - 1;

                return (
                  <Pressable
                    key={block.id}
                    onPress={() => openEditBlockModal(block)}
                    style={({ pressed }) => [
                      styles.blockCard,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.blockIconBox,
                        { backgroundColor: catMeta.bg },
                      ]}
                    >
                      <Ionicons
                        name={
                          catMeta.icon as React.ComponentProps<
                            typeof Ionicons
                          >['name']
                        }
                        size={18}
                        color={catMeta.color}
                      />
                    </View>

                    <View style={styles.blockBody}>
                      <Text style={styles.blockTitle} numberOfLines={2}>
                        {block.title}
                      </Text>
                      <Text style={styles.blockSub}>
                        {catMeta.label} · {block.durationMin} мин
                      </Text>
                    </View>

                    <View style={styles.reorderCol}>
                      <Pressable
                        onPress={() =>
                          moveBlockInScenario(activeScenario.id, block.id, 'up')
                        }
                        disabled={isFirst}
                        hitSlop={6}
                        style={({ pressed }) => [
                          styles.reorderBtn,
                          isFirst && styles.reorderBtnDisabled,
                          pressed && !isFirst && styles.pressed,
                        ]}
                        accessibilityLabel="Поднять блок вверх"
                      >
                        <Text style={styles.reorderArrow}>↑</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          moveBlockInScenario(
                            activeScenario.id,
                            block.id,
                            'down',
                          )
                        }
                        disabled={isLast}
                        hitSlop={6}
                        style={({ pressed }) => [
                          styles.reorderBtn,
                          isLast && styles.reorderBtnDisabled,
                          pressed && !isLast && styles.pressed,
                        ]}
                        accessibilityLabel="Опустить блок вниз"
                      >
                        <Text style={styles.reorderArrow}>↓</Text>
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          <Pressable
            onPress={handleAddPracticalBlock}
            style={({ pressed }) => [
              styles.addBlockBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
            <Text style={styles.addBlockBtnText}>
              + Добавить практический блок
            </Text>
          </Pressable>
        </View>

        {/* Lavender Methodological Tip Card */}
        <View style={styles.tipCard}>
          <View style={styles.tipHeader}>
            <Ionicons
              name="sparkles-outline"
              size={17}
              color={colors.lavenderText}
            />
            <Text style={styles.tipTitle}>Методический совет</Text>
          </View>
          <Text style={styles.tipText}>{methodologicalTip}</Text>
          <Pressable
            onPress={() => router.push('/teacher/assistant')}
            style={({ pressed }) => [
              styles.tipLinkBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.tipLinkText}>
              Открыть методический ИИ →
            </Text>
          </Pressable>
        </View>

        {savedNotice ? (
          <View style={styles.savedToast}>
            <Ionicons
              name="checkmark-circle"
              size={17}
              color={colors.primary}
            />
            <Text style={styles.savedToastText}>
              Сценарий сохранён в вашей библиотеке
            </Text>
          </View>
        ) : null}

        {/* Bottom Actions */}
        <View style={styles.bottomActions}>
          <Pressable
            onPress={() => setPreviewOpen(true)}
            style={({ pressed }) => [
              styles.secondaryBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="eye-outline" size={17} color={colors.primary} />
            <Text style={styles.secondaryBtnText}>Предпросмотр</Text>
          </Pressable>

          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="checkmark-outline"
              size={17}
              color={colors.onPrimary}
            />
            <Text style={styles.primaryBtnText}>Сохранить</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Edit Block Modal */}
      <Modal
        visible={Boolean(editingBlock)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingBlock(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Редактировать блок</Text>
              <Pressable onPress={() => setEditingBlock(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.modalField}>
              <Text style={styles.fieldLabel}>Название блока</Text>
              <TextInput
                value={blockTitleInput}
                onChangeText={setBlockTitleInput}
                placeholder="Название этапа..."
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
            </View>

            <View style={styles.modalField}>
              <Text style={styles.fieldLabel}>Длительность (минут)</Text>
              <View style={styles.durationRow}>
                <Pressable
                  onPress={() => {
                    const cur = parseInt(blockDurationInput, 10) || 10;
                    setBlockDurationInput(String(Math.max(1, cur - 5)));
                  }}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>−5</Text>
                </Pressable>
                <TextInput
                  value={blockDurationInput}
                  onChangeText={setBlockDurationInput}
                  keyboardType="number-pad"
                  style={[styles.modalInput, styles.durationInput]}
                />
                <Pressable
                  onPress={() => {
                    const cur = parseInt(blockDurationInput, 10) || 10;
                    setBlockDurationInput(String(Math.min(90, cur + 5)));
                  }}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>+5</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.modalField}>
              <Text style={styles.fieldLabel}>Тип этапа</Text>
              <View style={styles.catChipsWrap}>
                {CATEGORIES.map(cat => {
                  const meta = BLOCK_CATEGORY_META[cat];
                  const selected = blockCategoryInput === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setBlockCategoryInput(cat)}
                      style={[
                        styles.catChip,
                        selected && {
                          backgroundColor: meta.bg,
                          borderColor: meta.color,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          selected && { color: meta.color },
                        ]}
                      >
                        {meta.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={handleDeleteBlock}
                style={({ pressed }) => [
                  styles.deleteBlockBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
                <Text style={styles.deleteBlockText}>Удалить</Text>
              </Pressable>

              <Pressable
                onPress={handleApplyBlockEdit}
                style={({ pressed }) => [
                  styles.saveModalBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.saveModalText}>Применить</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Preview Lesson Plan Modal */}
      <Modal
        visible={previewOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.previewCard]}>
            <View style={styles.modalHeader}>
              <View style={styles.previewHeaderCol}>
                <Text style={styles.previewEyebrow}>ПЛАН ЗАНЯТИЯ</Text>
                <Text style={styles.modalTitle} numberOfLines={2}>
                  {activeScenario.title || 'Занятие без названия'}
                </Text>
              </View>
              <Pressable onPress={() => setPreviewOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.previewMeta}>
              {SUBJECT_META[activeScenario.subject].label} · {totalMinutes}{' '}
              {pluralizeMinutes(totalMinutes)} · {activeScenario.blocks.length}{' '}
              {pluralizeBlocks(activeScenario.blocks.length)}
            </Text>

            <ScrollView
              style={styles.previewScroll}
              contentContainerStyle={styles.previewScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {timelineRows.map(row => {
                const catMeta = BLOCK_CATEGORY_META[row.category];
                return (
                  <View key={row.id} style={styles.previewItem}>
                    <View
                      style={[
                        styles.previewNumBadge,
                        { backgroundColor: catMeta.bg },
                      ]}
                    >
                      <Text
                        style={[styles.previewNumText, { color: catMeta.color }]}
                      >
                        {row.index}
                      </Text>
                    </View>
                    <View style={styles.previewItemBody}>
                      <Text style={styles.previewItemTitle}>{row.title}</Text>
                      <Text style={styles.previewItemMeta}>
                        {row.rangeLabel} · {catMeta.label} ({row.durationMin} мин)
                      </Text>
                      {row.notes ? (
                        <Text style={styles.previewItemNotes}>{row.notes}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={handleSharePlan}
                style={({ pressed }) => [
                  styles.shareBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="share-outline"
                  size={17}
                  color={colors.primary}
                />
                <Text style={styles.shareBtnText}>Поделиться</Text>
              </Pressable>

              <Pressable
                onPress={() => setPreviewOpen(false)}
                style={({ pressed }) => [
                  styles.saveModalBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.saveModalText}>Закрыть</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  headerTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  screenTitle: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.7,
  },
  screenSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  newScenarioBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.softButton,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  newScenarioBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  scenariosStrip: {
    gap: spacing.sm,
  },
  scenarioTab: {
    maxWidth: 210,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.chip,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  scenarioTabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  scenarioTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  scenarioTabTextActive: {
    color: colors.onPrimary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardMetaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  titleInput: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subjectsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  subjectChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.chip,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  subjectChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  subjectChipTextActive: {
    color: colors.onPrimary,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  summaryPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
  },
  summaryPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  blocksList: {
    gap: spacing.sm,
  },
  blockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  blockIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  blockTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  blockSub: {
    fontSize: 12,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  reorderCol: {
    flexDirection: 'row',
    gap: 4,
  },
  reorderBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reorderBtnDisabled: {
    opacity: 0.35,
  },
  reorderArrow: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  addBlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
  },
  addBlockBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  tipCard: {
    backgroundColor: colors.lavenderBg,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  tipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  tipTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.lavenderText,
  },
  tipText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  tipLinkBtn: {
    alignSelf: 'flex-start',
    paddingTop: 2,
  },
  tipLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.lavenderText,
  },
  savedToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.mintBg,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  savedToastText: {
    flex: 1,
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  bottomActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  primaryBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 53, 44, 0.38)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  previewCard: {
    maxHeight: '84%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  previewHeaderCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  previewEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textEyebrow,
    letterSpacing: 0.8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modalField: {
    gap: spacing.xs,
  },
  modalInput: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 14,
    color: colors.textPrimary,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  durationInput: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '700',
  },
  stepBtn: {
    width: 44,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.softButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  catChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  catChip: {
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  deleteBlockBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.sandBg,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  deleteBlockText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.danger,
  },
  saveModalBtn: {
    flex: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  saveModalText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  shareBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  previewMeta: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  previewScroll: {
    maxHeight: 360,
  },
  previewScrollContent: {
    gap: spacing.sm,
  },
  previewItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  previewNumBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewNumText: {
    fontSize: 13,
    fontWeight: '800',
  },
  previewItemBody: {
    flex: 1,
    gap: 2,
  },
  previewItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  previewItemMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  previewItemNotes: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.78,
  },
});
