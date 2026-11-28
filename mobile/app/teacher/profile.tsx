import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRole } from '../../src/context/RoleContext';
import { useTeacher } from '../../src/context/TeacherContext';
import { colors, radii, spacing } from '../../src/theme/tokens';

export default function TeacherProfileScreen() {
  const router = useRouter();
  const { switchToStudent } = useRole();
  const { scenarios, calendarEvents, settings, updateSettings } = useTeacher();

  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const savedCount = useMemo(
    () => scenarios.filter(s => s.status === 'saved').length,
    [scenarios],
  );
  const completedLessonsCount = useMemo(
    () => calendarEvents.filter(ev => ev.completed).length,
    [calendarEvents],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Профиль</Text>
          <Text style={styles.screenSubtitle}>
            Настройки мастерской и управление пространством.
          </Text>
        </View>

        {/* Teacher Identity Card */}
        <View style={styles.card}>
          <View style={styles.identityRow}>
            <View style={styles.avatarCircle}>
              <Ionicons name="school-outline" size={24} color={colors.primary} />
            </View>
            <View style={styles.identityInfo}>
              <View style={styles.identityTitleRow}>
                <Text style={styles.identityTitle}>Преподаватель</Text>
                <View style={styles.proBadge}>
                  <Text style={styles.proBadgeText}>PRO</Text>
                </View>
              </View>
              <Text style={styles.identitySub}>Личное пространство</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{scenarios.length}</Text>
              <Text style={styles.statLabel}>Сценариев</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{savedCount}</Text>
              <Text style={styles.statLabel}>Готовых</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{completedLessonsCount}</Text>
              <Text style={styles.statLabel}>Проведено</Text>
            </View>
          </View>
        </View>

        {/* My Account Section */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Мой аккаунт</Text>
          <View style={styles.menuCard}>
            <Pressable
              onPress={() => router.push('/teacher/library')}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowBorder,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.blueBg }]}>
                <Ionicons
                  name="folder-open-outline"
                  size={18}
                  color={colors.blueText}
                />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>Моя библиотека</Text>
                <Text style={styles.menuSub}>
                  Сценарии занятий и конспекты
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>

            <Pressable
              onPress={() => setSubscriptionOpen(true)}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowBorder,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[styles.menuIcon, { backgroundColor: colors.lavenderBg }]}
              >
                <Ionicons
                  name="sparkles-outline"
                  size={18}
                  color={colors.lavenderText}
                />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>Подписка</Text>
                <Text style={styles.menuSub}>30 дней бесплатно</Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>

            <Pressable
              onPress={() => setSettingsOpen(true)}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowBorder,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.mintBg }]}>
                <Ionicons
                  name="options-outline"
                  size={18}
                  color={colors.mintText}
                />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>Настройки</Text>
                <Text style={styles.menuSub}>Цель и уведомления</Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>

            <Pressable
              onPress={() => router.push('/welcome')}
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.menuIcon,
                  { backgroundColor: colors.brandLavenderSurface },
                ]}
              >
                <Ionicons
                  name="sparkles-outline"
                  size={18}
                  color={colors.brandPurple}
                />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>
                  Показать приветственный экран
                </Text>
                <Text style={styles.menuSub}>
                  Выбор роли и знакомство с «СоЗнанием»
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
          </View>
        </View>

        {/* Workspace Role Switch Card */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Рабочее пространство</Text>
          <View style={styles.card}>
            <View style={styles.switchHeader}>
              <View
                style={[styles.menuIcon, { backgroundColor: colors.softButton }]}
              >
                <Ionicons
                  name="swap-horizontal-outline"
                  size={18}
                  color={colors.primary}
                />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.cardTitle}>Переключить роль</Text>
                <Text style={styles.menuSub}>
                  Вернуться к обучению и разбору задач
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => {
                switchToStudent();
                router.replace('/(tabs)');
              }}
              style={({ pressed }) => [
                styles.switchRoleBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.switchRoleBtnText}>Я студент →</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Subscription Info Modal */}
      <Modal
        visible={subscriptionOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSubscriptionOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleGroup}>
                <View style={styles.proBadge}>
                  <Text style={styles.proBadgeText}>PRO</Text>
                </View>
                <Text style={styles.modalTitle}>Мастерская преподавателя</Text>
              </View>
              <Pressable onPress={() => setSubscriptionOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              Пробный период: 30 дней бесплатно, далее гибкий тариф для
              преподавателей.
            </Text>

            <View style={styles.planBenefits}>
              {[
                'Неограниченное число сценариев занятий в конструкторе',
                'Живой методический ИИ для проектирования лекций и семинаров',
                'Экспорт и передача готовых таймлайнов занятий коллегам',
                'Личный календарь занятий и учёт проведённых уроков',
              ].map(benefit => (
                <View key={benefit} style={styles.benefitRow}>
                  <Ionicons
                    name="checkmark-circle"
                    size={17}
                    color={colors.primary}
                  />
                  <Text style={styles.benefitText}>{benefit}</Text>
                </View>
              ))}
            </View>

            <Pressable
              onPress={() => setSubscriptionOpen(false)}
              style={({ pressed }) => [
                styles.modalPrimaryBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.modalPrimaryBtnText}>Понятно</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Settings Modal */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Настройки</Text>
              <Pressable onPress={() => setSettingsOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.settingBlock}>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingTitle}>Цель занятий в неделю</Text>
                <Text style={styles.settingSub}>
                  Ориентир для личного планирования
                </Text>
              </View>
              <View style={styles.goalStepper}>
                <Pressable
                  onPress={() =>
                    updateSettings({
                      weeklyGoalLessons: Math.max(
                        1,
                        settings.weeklyGoalLessons - 1,
                      ),
                    })
                  }
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>−</Text>
                </Pressable>
                <Text style={styles.goalValue}>
                  {settings.weeklyGoalLessons}
                </Text>
                <Pressable
                  onPress={() =>
                    updateSettings({
                      weeklyGoalLessons: Math.min(
                        20,
                        settings.weeklyGoalLessons + 1,
                      ),
                    })
                  }
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>+</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingTitle}>Напоминания о занятиях</Text>
                <Text style={styles.settingSub}>
                  Уведомления за 30 минут до начала
                </Text>
              </View>
              <Switch
                value={settings.remindersEnabled}
                onValueChange={val => updateSettings({ remindersEnabled: val })}
                trackColor={{
                  false: colors.progressTrack,
                  true: colors.primaryMuted,
                }}
                thumbColor={
                  settings.remindersEnabled
                    ? colors.primary
                    : colors.textMuted
                }
              />
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingTitle}>Методические подсказки</Text>
                <Text style={styles.settingSub}>
                  Рекомендации по балансу блоков
                </Text>
              </View>
              <Switch
                value={settings.socraticHintsEnabled}
                onValueChange={val =>
                  updateSettings({ socraticHintsEnabled: val })
                }
                trackColor={{
                  false: colors.progressTrack,
                  true: colors.primaryMuted,
                }}
                thumbColor={
                  settings.socraticHintsEnabled
                    ? colors.primary
                    : colors.textMuted
                }
              />
            </View>

            <Pressable
              onPress={() => setSettingsOpen(false)}
              style={({ pressed }) => [
                styles.modalPrimaryBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.modalPrimaryBtnText}>Готово</Text>
            </Pressable>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.mintBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  identityTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  identityTitle: {
    flexShrink: 1,
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  proBadge: {
    backgroundColor: colors.lavenderBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  proBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.lavenderText,
    letterSpacing: 0.4,
  },
  identitySub: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  sectionBlock: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  menuSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  switchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  switchRoleBtn: {
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRoleBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  modalTitleGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  modalTitle: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  planBenefits: {
    gap: spacing.sm,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  benefitText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  settingBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  settingTextCol: {
    flex: 1,
    gap: 2,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  settingSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  goalStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.softButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary,
  },
  goalValue: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  modalPrimaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
