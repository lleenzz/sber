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
import { useChats } from '../../src/context/ChatsContext';
import { SUBJECT_META, colors, radii, spacing } from '../../src/theme/tokens';
import type { MistakeLogEntry, SubjectId } from '../../src/types/chat';

type SubjectFilter = 'all' | SubjectId;

const FILTERS: Array<{ id: SubjectFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'physics', label: 'Физика' },
  { id: 'math', label: 'Вышмат' },
  { id: 'cs', label: 'Информатика' },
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
        {/* Top Row */}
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

        {/* Mistake Block */}
        <View style={styles.infoBox}>
          <View style={styles.infoLabelRow}>
            <Ionicons
              name="alert-circle-outline"
              size={14}
              color={colors.warning}
            />
            <Text style={[styles.infoLabel, { color: colors.warning }]}>
              Что пошло не так
            </Text>
          </View>
          <Text style={styles.infoText}>{item.mistakeText}</Text>
        </View>

        {/* Insight Block */}
        <View style={styles.infoBox}>
          <View style={styles.infoLabelRow}>
            <Ionicons
              name="bulb-outline"
              size={14}
              color={colors.success}
            />
            <Text style={[styles.infoLabel, { color: colors.success }]}>
              К какому выводу пришли
            </Text>
          </View>
          <Text style={styles.infoText}>{item.insightText}</Text>
        </View>

        {/* Actions */}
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
              color={item.resolved ? colors.success : colors.textSecondary}
            />
            <Text
              style={[
                styles.resolveBtnText,
                item.resolved && { color: colors.success },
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
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.headerBlock}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.screenTitle}>Ошибки</Text>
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
        <Text style={styles.screenSubtitle}>
          Автоматический дневник трудных мест и найденных инсайтов
        </Text>

        {/* Subject Filter Chips */}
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
                ? colors.primaryMuted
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
                color={colors.success}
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
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  counterPill: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  counterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  screenSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  filtersRow: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.sm,
  },
  filterChip: {
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.pill,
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
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardResolved: {
    borderColor: 'rgba(129, 201, 149, 0.3)',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subjectBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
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
    backgroundColor: colors.elevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  resolveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  resolveBtnDone: {
    backgroundColor: colors.successMuted,
    borderColor: 'rgba(129, 201, 149, 0.35)',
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
    backgroundColor: colors.primaryMuted,
    borderRadius: radii.pill,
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
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  emptyIconBox: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.successMuted,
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
