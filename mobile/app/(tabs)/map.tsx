import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';
import { useChats } from '../../src/context/ChatsContext';
import { getErrorMessage } from '../../src/services/api';
import { SUBJECT_META, SUBJECT_ORDER, colors, radii, spacing } from '../../src/theme/tokens';
import type { SubjectId } from '../../src/types/chat';

type NodeStatus = 'mastered' | 'review' | 'learning' | 'upcoming';

interface KnowledgeNode {
  id: string;
  label: string;
  status: NodeStatus;
  /** Normalized x in 0..1 */
  x: number;
  /** Row index (0-based) */
  row: number;
  note: string;
}

interface KnowledgeEdge {
  from: string;
  to: string;
}

interface SubjectMapData {
  sectionTitle: string;
  masteryPercent: number;
  rows: number;
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
}

const SUBJECTS: SubjectId[] = SUBJECT_ORDER;

const STATUS_META: Record<
  NodeStatus,
  { label: string; bg: string; text: string; borderColor?: string }
> = {
  mastered: {
    label: 'Освоено',
    bg: colors.mintBg,
    text: colors.mintText,
  },
  review: {
    label: 'Повторить',
    bg: colors.sandBg,
    text: colors.sandText,
  },
  learning: {
    label: 'Изучается',
    bg: colors.lavenderBg,
    text: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  upcoming: {
    label: 'Впереди',
    bg: colors.neutralNodeBg,
    text: colors.textSecondary,
  },
};

const MAPS_BY_SUBJECT: Record<SubjectId, SubjectMapData> = {
  physics: {
    sectionTitle: 'Механика и динамика',
    masteryPercent: 48,
    rows: 5,
    nodes: [
      {
        id: 'kinematics',
        label: 'Кинематика',
        status: 'mastered',
        x: 0.5,
        row: 0,
        note: 'Координаты, скорость и ускорение — база для описания любого движения.',
      },
      {
        id: 'newton',
        label: 'Законы Ньютона',
        status: 'mastered',
        x: 0.25,
        row: 1,
        note: 'Связь равнодействующей силы с ускорением тела и инерциальными системами.',
      },
      {
        id: 'vectors',
        label: 'Векторы сил',
        status: 'review',
        x: 0.75,
        row: 1,
        note: 'Разложение сил на оси и аккуратная работа с углами.',
      },
      {
        id: 'friction',
        label: 'Сила трения',
        status: 'learning',
        x: 0.25,
        row: 2,
        note: 'Трение покоя и скольжения: почему направление зависит от тенденции движения.',
      },
      {
        id: 'normal',
        label: 'Реакция опоры',
        status: 'mastered',
        x: 0.75,
        row: 2,
        note: 'Перпендикулярная контактная сила, которая не равна автоматически mg.',
      },
      {
        id: 'inclined',
        label: 'Наклонная плоскость',
        status: 'learning',
        x: 0.5,
        row: 3,
        note: 'Проекции mg·sin(α) и mg·cos(α) на оси OX и OY вдоль склона.',
      },
      {
        id: 'conservation',
        label: 'Законы сохранения',
        status: 'upcoming',
        x: 0.5,
        row: 4,
        note: 'Импульс и механическая энергия — следующий этап после динамики.',
      },
    ],
    edges: [
      { from: 'kinematics', to: 'newton' },
      { from: 'kinematics', to: 'vectors' },
      { from: 'newton', to: 'friction' },
      { from: 'vectors', to: 'normal' },
      { from: 'friction', to: 'inclined' },
      { from: 'normal', to: 'inclined' },
      { from: 'inclined', to: 'conservation' },
    ],
  },
  math: {
    sectionTitle: 'Введение в матанализ',
    masteryPercent: 40,
    rows: 5,
    nodes: [
      {
        id: 'functions',
        label: 'Функции',
        status: 'mastered',
        x: 0.5,
        row: 0,
        note: 'Область определения, монотонность, асимптоты и поведение на бесконечности.',
      },
      {
        id: 'sequences',
        label: 'Последовательности',
        status: 'mastered',
        x: 0.5,
        row: 1,
        note: 'Сходимость числовых последовательностей и ограниченность.',
      },
      {
        id: 'limits',
        label: 'Пределы',
        status: 'review',
        x: 0.5,
        row: 2,
        note: 'Замечательные пределы и эквивалентные бесконечно малые.',
      },
      {
        id: 'indeterminate',
        label: 'Неопределённости',
        status: 'learning',
        x: 0.5,
        row: 3,
        note: 'Раскрытие 0/0, ∞/∞ и выбор подходящего алгебраического преобразования.',
      },
      {
        id: 'derivative',
        label: 'Производная',
        status: 'upcoming',
        x: 0.5,
        row: 4,
        note: 'Скорость изменения функции, касательная и исследование экстремумов.',
      },
    ],
    edges: [
      { from: 'functions', to: 'sequences' },
      { from: 'sequences', to: 'limits' },
      { from: 'limits', to: 'indeterminate' },
      { from: 'indeterminate', to: 'derivative' },
    ],
  },
  cs: {
    sectionTitle: 'Алгоритмы и структуры',
    masteryPercent: 52,
    rows: 5,
    nodes: [
      {
        id: 'basics',
        label: 'Основы программирования',
        status: 'mastered',
        x: 0.5,
        row: 0,
        note: 'Переменные, типы данных и базовая трассировка выполнения.',
      },
      {
        id: 'arrays',
        label: 'Массивы',
        status: 'mastered',
        x: 0.25,
        row: 1,
        note: 'Непрерывная память и доступ по индексу за O(1).',
      },
      {
        id: 'loops',
        label: 'Циклы',
        status: 'mastered',
        x: 0.75,
        row: 1,
        note: 'Инвариант цикла и корректное условие завершения.',
      },
      {
        id: 'indices',
        label: 'Индексы',
        status: 'review',
        x: 0.25,
        row: 2,
        note: 'Два указателя и контроль границ, чтобы избежать off-by-one.',
      },
      {
        id: 'conditions',
        label: 'Условия',
        status: 'mastered',
        x: 0.75,
        row: 2,
        note: 'Ветвления, неравенства и разбор граничных случаев.',
      },
      {
        id: 'binary_search',
        label: 'Бинарный поиск',
        status: 'learning',
        x: 0.5,
        row: 3,
        note: 'Сужение интервала [L, R] через середину M = (L + R) // 2.',
      },
      {
        id: 'sorting',
        label: 'Сортировки',
        status: 'upcoming',
        x: 0.25,
        row: 4,
        note: 'Слияние, быстрая сортировка и устойчивость порядка.',
      },
      {
        id: 'complexity',
        label: 'Сложность',
        status: 'upcoming',
        x: 0.75,
        row: 4,
        note: 'Оценка времени и памяти в нотации O(n), O(n log n).',
      },
    ],
    edges: [
      { from: 'basics', to: 'arrays' },
      { from: 'basics', to: 'loops' },
      { from: 'arrays', to: 'indices' },
      { from: 'loops', to: 'conditions' },
      { from: 'indices', to: 'binary_search' },
      { from: 'conditions', to: 'binary_search' },
      { from: 'binary_search', to: 'sorting' },
      { from: 'binary_search', to: 'complexity' },
    ],
  },
};

const ROW_HEIGHT = 68;
const NODE_HEIGHT = 38;
const NODE_WIDTH_SINGLE = 176;
const NODE_WIDTH_DOUBLE = 142;

export default function KnowledgeMapScreen() {
  const router = useRouter();
  const { createChat, sessions, isLoaded } = useChats();

  const [subject, setSubject] = useState<SubjectId>('math');
  const [selectedIds, setSelectedIds] = useState<Record<SubjectId, string>>({
    physics: 'inclined',
    math: 'indeterminate',
    cs: 'binary_search',
  });
  const [canvasWidth, setCanvasWidth] = useState(320);
  const [isCreating, setIsCreating] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const mapData = MAPS_BY_SUBJECT[subject];
  const selectedId = selectedIds[subject];
  const selectedNode = useMemo(
    () => mapData.nodes.find(n => n.id === selectedId) ?? mapData.nodes[0],
    [mapData.nodes, selectedId],
  );

  const rowCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const node of mapData.nodes) {
      counts[node.row] = (counts[node.row] ?? 0) + 1;
    }
    return counts;
  }, [mapData.nodes]);

  const nodePositions = useMemo(() => {
    const map: Record<string, { cx: number; cy: number; width: number }> = {};
    for (const node of mapData.nodes) {
      const isDoubleRow = (rowCounts[node.row] ?? 1) > 1;
      const maxDoubleW = Math.max(112, Math.floor((canvasWidth - 20) / 2));
      const width = isDoubleRow
        ? Math.min(NODE_WIDTH_DOUBLE, maxDoubleW)
        : Math.min(NODE_WIDTH_SINGLE, canvasWidth - 16);
      const half = width / 2;
      const rawCx = node.x * canvasWidth;
      const cx = Math.max(half + 4, Math.min(canvasWidth - half - 4, rawCx));
      const cy = node.row * ROW_HEIGHT + NODE_HEIGHT / 2 + 8;
      map[node.id] = { cx, cy, width };
    }
    return map;
  }, [canvasWidth, mapData.nodes, rowCounts]);

  const canvasHeight = mapData.rows * ROW_HEIGHT + 8;

  const handleCanvasLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - canvasWidth) > 1) {
      setCanvasWidth(w);
    }
  };

  const handleOpenTopicChat = async () => {
    if (isCreating || !isLoaded) return;
    setIsCreating(true);
    setChatError(null);
    try {
      const id = `${subject}:${selectedNode.id}`;
      const existing = sessions.find(session => session.topicId === id && !session.isCompleted);
      const session = existing ?? await createChat({
        subject,
        module: 'custom',
        topic: { id, title: selectedNode.label },
      });
      router.push(`/chat/${session.id}`);
    } catch (error) {
      setChatError(getErrorMessage(error));
    } finally {
      setIsCreating(false);
    }
  };

  const selectedStatusMeta = STATUS_META[selectedNode.status];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Карта знаний</Text>
          <Text style={styles.screenSubtitle}>
            Каждое открытие связано с другим.
          </Text>
        </View>

        {/* Subject Switcher */}
        <View style={styles.subjectsRow}>
          {SUBJECTS.map(id => {
            const meta = SUBJECT_META[id];
            const active = subject === id;
            return (
              <Pressable
                key={id}
                onPress={() => setSubject(id)}
                style={[
                  styles.subjectChip,
                  active && styles.subjectChipActive,
                ]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.subjectChipText,
                    active && styles.subjectChipTextActive,
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Section Mastery Card + Graph */}
        <View style={styles.card}>
          <View style={styles.masteryTop}>
            <View style={styles.masteryTitleCol}>
              <Text style={styles.eyebrow}>ОСВОЕНИЕ РАЗДЕЛА</Text>
              <Text style={styles.cardTitle}>{mapData.sectionTitle}</Text>
            </View>
            <Text style={styles.masteryPct}>{mapData.masteryPercent}%</Text>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${mapData.masteryPercent}%` },
              ]}
            />
          </View>

          {/* Interactive Node Graph */}
          <View
            style={[styles.graphCanvas, { height: canvasHeight }]}
            onLayout={handleCanvasLayout}
          >
            <Svg
              width={canvasWidth}
              height={canvasHeight}
              style={StyleSheet.absoluteFill}
            >
              {mapData.edges.map((edge, idx) => {
                const fromPos = nodePositions[edge.from];
                const toPos = nodePositions[edge.to];
                if (!fromPos || !toPos) return null;
                return (
                  <Line
                    key={`${edge.from}-${edge.to}-${idx}`}
                    x1={fromPos.cx}
                    y1={fromPos.cy}
                    x2={toPos.cx}
                    y2={toPos.cy}
                    stroke="#D4DDD0"
                    strokeWidth={2}
                  />
                );
              })}
            </Svg>

            {mapData.nodes.map(node => {
              const pos = nodePositions[node.id];
              if (!pos) return null;
              const statusStyle = STATUS_META[node.status];
              const isSelected = node.id === selectedNode.id;

              return (
                <Pressable
                  key={node.id}
                  onPress={() =>
                    setSelectedIds(prev => ({ ...prev, [subject]: node.id }))
                  }
                  style={({ pressed }) => [
                    styles.nodeCapsule,
                    {
                      left: pos.cx - pos.width / 2,
                      top: pos.cy - NODE_HEIGHT / 2,
                      width: pos.width,
                      height: NODE_HEIGHT,
                      backgroundColor: statusStyle.bg,
                      borderColor:
                        statusStyle.borderColor ??
                        (isSelected ? colors.primary : 'transparent'),
                      borderWidth:
                        node.status === 'learning' || isSelected ? 1.5 : 1,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.nodeLabel,
                      { color: statusStyle.text },
                    ]}
                  >
                    {node.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            {(
              ['mastered', 'review', 'learning', 'upcoming'] as NodeStatus[]
            ).map(st => {
              const item = STATUS_META[st];
              return (
                <View key={st} style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: item.bg },
                      item.borderColor
                        ? { borderWidth: 1, borderColor: item.borderColor }
                        : null,
                    ]}
                  />
                  <Text style={styles.legendText}>{item.label}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Selected Topic Card */}
        <View style={styles.card}>
          <View style={styles.selectedHeader}>
            <Text style={styles.eyebrow}>ВЫБРАННАЯ ТЕМА</Text>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: selectedStatusMeta.bg },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: selectedStatusMeta.text },
                ]}
              >
                {selectedStatusMeta.label}
              </Text>
            </View>
          </View>

          <Text style={styles.selectedTitle}>{selectedNode.label}</Text>
          <Text style={styles.selectedNote}>{selectedNode.note}</Text>

          <Pressable
            onPress={handleOpenTopicChat}
            disabled={isCreating || !isLoaded}
            style={({ pressed }) => [
              styles.topicBtn,
              pressed && styles.pressed,
            ]}
          >
            {isCreating ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons
                  name="chatbubble-outline"
                  size={16}
                  color={colors.onPrimary}
                />
                <Text style={styles.topicBtnText}>Разобрать тему в чате</Text>
              </>
            )}
          </Pressable>
          {chatError ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{chatError}</Text> : null}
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
  subjectsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  subjectChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.chip,
    backgroundColor: colors.surface,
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
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  subjectChipTextActive: {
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
  masteryTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  masteryTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textEyebrow,
    letterSpacing: 0.9,
    flexShrink: 1,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  masteryPct: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
  },
  progressTrack: {
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.pill,
    backgroundColor: colors.progressFill,
  },
  graphCanvas: {
    position: 'relative',
    width: '100%',
    marginTop: spacing.xs,
  },
  nodeCapsule: {
    position: 'absolute',
    borderRadius: radii.chip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  nodeLabel: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  selectedTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  selectedNote: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  topicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    marginTop: spacing.xs,
  },
  topicBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
