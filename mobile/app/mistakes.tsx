import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useChats } from '../src/context/ChatsContext';
import { SUBJECT_META, SUBJECT_ORDER, colors, radii, spacing } from '../src/theme/tokens';
import type { MistakeLogEntry, SubjectId } from '../src/types/chat';

type SubjectFilter = 'all' | SubjectId;

const FILTERS: Array<{ id: SubjectFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  ...SUBJECT_ORDER.map(id => ({ id, label: SUBJECT_META[id].label })),
];

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day}.${month} · ${hours}:${mins}`;
}

export default function MistakesScreen() {
  const router = useRouter();
  const { mistakeLog, sessions, toggleMistakeResolved } = useChats();
  const [filter, setFilter] = useState<SubjectFilter>('all');

  const existingChatIds = useMemo(
    () => new Set(sessions.map(s => s.id)),
    [sessions],
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return mistakeLog;
    return mistakeLog.filter(entry => entry.subject === filter);
  }, [filter, mistakeLog]);

  const unresolvedCount = useMemo(
    () => filtered.filter(entry => !entry.resolved).length,
    [filtered],
  );

  const renderCard = ({ item }: { item: MistakeLogEntry }) => {
    const meta = SUBJECT_META[item.subject];
    const chatExists = existingChatIds.has(item.chatId);

    return (
      <View
        style={[
          styles.card,
          item.resolved && styles.cardResolved,
        ]}
      >
        <View style={styles.cardTopRow}>
          <View style={[styles.subjectBadge, { backgroundColor: meta.muted }]}>
            <Text style={[styles.subjectText, { color: meta.accent }]}>
              {meta.label}
            </Text>
          </View>
          <Text style={styles.timestamp}>{formatDateTime(item.createdAt)}</Text>
        </View>

        <Text style={styles.topicTitle} numberOfLines={2}>
          {item.topic}
        </Text>

        <View style={[styles.infoBox, styles.mistakeBox]}>
          <View style={styles.infoLabelRow}>
            <Ionicons
              name="alert-circle-outline"
              size={14}
              color={colors.sandText}
            />
            <Text style={[styles.infoLabel, { color: colors.sandText }]}>
              Что пошло не так
            </Text>
          </View>
          <Text style={styles.infoText}>{item.mistakeText}</Text>
        </View>

        <View style={[styles.infoBox, styles.insightBox]}>
          <View style={styles.infoLabelRow}>
            <Ionicons
              name="bulb-outline"
              size={14}
              color={colors.mintText}
            />
            <Text style={[styles.infoLabel, { color: colors.mintText }]}>
              К какому выводу пришли
            </Text>
          </View>
          <Text style={styles.infoText}>{item.insightText}</Text>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => toggleMistakeResolved(item.id)}
            style={({ pressed }) => [
              styles.resolveBtn,
              item.resolved && styles.resolveBtnDone,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={item.resolved ? 'checkbox' : 'square-outline'}
              size={17}
              color={item.resolved ? colors.mintText : colors.textSecondary}
            />
            <Text
              style={[
                styles.resolveBtnText,
                item.resolved && { color: colors.mintText },
              ]}
            >
              Разобрано
            </Text>
          </Pressable>

          {chatExists ? (
            <Pressable
              onPress={() => router.push(`/chat/${item.chatId}`)}
              style={({ pressed }) => [
                styles.chatLinkBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.chatLinkText}>Открыть чат</Text>
              <Ionicons
                name="arrow-forward"
                size={14}
                color={colors.primary}
              />
            </Pressable>
          ) : (
            <Text style={styles.deletedNote}>Чат удалён</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerBlock}>
        <View style={styles.navRow}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            style={({ pressed }) => [
              styles.backBtn,
              pressed && styles.pressed,
            ]}
            accessibilityLabel="Назад"
          >
            <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
            <Text style={styles.backText}>Назад</Text>
          </Pressable>

          {filtered.length > 0 ? (
            <View style={styles.counterPill}>
              <Text style={styles.counterText}>
                {unresolvedCount > 0
                  ? `К разбору: ${unresolvedCount}`
                  : `Всего: ${filtered.length}`}
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.screenTitle}>Дневник ошибок</Text>
        <Text style={styles.screenSubtitle}>
          Трудные места и выводы, к которым ты пришёл самостоятельно.
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersRow}
        >
          {FILTERS.map(item => {
            const active = filter === item.id;
            const accent =
              item.id === 'all'
                ? colors.primary
                : SUBJECT_META[item.id].accent;
            const muted =
              item.id === 'all'
                ? colors.mintBg
                : SUBJECT_META[item.id].muted;

            return (
              <Pressable
                key={item.id}
                onPress={() => setFilter(item.id)}
                style={[
                  styles.filterChip,
                  active && {
                    backgroundColor: muted,
                    borderColor: accent,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && { color: accent },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={renderCard}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconBox}>
              <Ionicons
                name="shield-checkmark-outline"
                size={28}
                color={colors.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {filter === 'all'
                ? 'Пока нет записей об ошибках'
                : 'По этому предмету записей пока нет'}
            </Text>
            <Text style={styles.emptySubtitle}>
              Записи появляются автоматически, когда в диалоге нажимаешь «Я в
              тупике», встречаешь трудное место или завершаешь разбор задачи.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerBlock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  backText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  counterPill: {
    backgroundColor: colors.sandBg,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  counterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.sandText,
  },
  screenSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  filtersRow: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.sm,
  },
  filterChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.chip,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardResolved: {
    borderColor: '#BFD7C2',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  subjectBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    flexShrink: 1,
  },
  subjectText: {
    fontSize: 11,
    fontWeight: '700',
  },
  timestamp: {
    fontSize: 12,
    color: colors.textMuted,
  },
  topicTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 21,
  },
  infoBox: {
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  mistakeBox: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
  insightBox: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  infoText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  resolveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  resolveBtnDone: {
    backgroundColor: colors.mintBg,
  },
  resolveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  chatLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.mintBg,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chatLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  deletedNote: {
    fontSize: 12,
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.78,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  emptyIconBox: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.mintBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
});
