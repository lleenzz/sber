import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { checkHealthApi, getErrorMessage } from '../services/api';
import {
  DEFAULT_API_BASE_URL,
  DEFAULT_INVITE_CODE,
  getApiConfig,
  loadApiConfig,
  normalizeApiBaseUrl,
  saveApiConfig,
} from '../services/config';
import { colors, radii, spacing } from '../theme/tokens';

interface ApiSettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

type HealthCheckState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string };

export function ApiSettingsModal({ visible, onClose }: ApiSettingsModalProps) {
  const [useMock, setUseMock] = useState<boolean>(getApiConfig().useMock);
  const [urlInput, setUrlInput] = useState<string>(getApiConfig().apiBaseUrl);
  const [inviteInput, setInviteInput] = useState<string>(
    getApiConfig().inviteCode,
  );
  const [healthState, setHealthState] = useState<HealthCheckState>({
    kind: 'idle',
  });
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setHealthState({ kind: 'idle' });
    setValidationError(null);
    loadApiConfig().then(cfg => {
      setUseMock(cfg.useMock);
      setUrlInput(cfg.apiBaseUrl || DEFAULT_API_BASE_URL);
      setInviteInput(cfg.inviteCode ?? DEFAULT_INVITE_CODE);
    });
  }, [visible]);

  const validateUrl = (raw: string): string | null => {
    const normalized = normalizeApiBaseUrl(raw);
    if (!normalized) {
      return 'Укажите адрес сервера (например, https://95.140.148.2).';
    }
    if (!/^https?:\/\/.+/i.test(normalized)) {
      return 'Адрес должен начинаться с http:// или https://';
    }
    return null;
  };

  const handleCheckConnection = async () => {
    const urlError = validateUrl(urlInput);
    if (urlError) {
      setValidationError(urlError);
      setHealthState({ kind: 'idle' });
      return;
    }

    setValidationError(null);
    setHealthState({ kind: 'checking' });
    try {
      const result = await checkHealthApi(urlInput);
      setHealthState({ kind: 'success', message: result.message });
    } catch (error) {
      setHealthState({ kind: 'error', message: getErrorMessage(error) });
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    const normalized = normalizeApiBaseUrl(urlInput) || DEFAULT_API_BASE_URL;
    if (!useMock) {
      const urlError = validateUrl(normalized);
      if (urlError) {
        setValidationError(urlError);
        return;
      }
    }

    setValidationError(null);
    setIsSaving(true);
    try {
      await saveApiConfig({
        useMock,
        apiBaseUrl: normalized,
        inviteCode: inviteInput.trim(),
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons
                name="server-outline"
                size={18}
                color={colors.primary}
              />
            </View>
            <View style={styles.headerTextCol}>
              <Text style={styles.title}>Подключение к серверу</Text>
              <Text style={styles.subtitle}>Настройка режима «СоЗнание»</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityLabel="Закрыть настройки"
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Mode Switcher: LIVE / DEMO */}
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>Режим работы</Text>
              <View style={styles.segmentTrack}>
                <Pressable
                  onPress={() => {
                    setUseMock(false);
                    setValidationError(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    !useMock && styles.segmentBtnLiveActive,
                  ]}
                >
                  <View
                    style={[
                      styles.modeDot,
                      {
                        backgroundColor: !useMock
                          ? colors.onPrimary
                          : colors.primary,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      !useMock && styles.segmentTextActive,
                    ]}
                  >
                    LIVE
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setUseMock(true);
                    setValidationError(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    useMock && styles.segmentBtnDemoActive,
                  ]}
                >
                  <View
                    style={[
                      styles.modeDot,
                      {
                        backgroundColor: useMock
                          ? colors.antiCheatText
                          : colors.sandText,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      useMock && styles.segmentTextDemoActive,
                    ]}
                  >
                    DEMO
                  </Text>
                </Pressable>
              </View>
              <Text style={styles.helperText}>
                {useMock
                  ? 'Офлайн-режим с локальным симулятором диалога — работает без сервера.'
                  : 'Реальный бэкенд FastAPI: Математика, Физика, Информатика и свои задачи.'}
              </Text>
            </View>

            {/* API Base URL */}
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>API Base URL</Text>
              <TextInput
                value={urlInput}
                onChangeText={val => {
                  setUrlInput(val);
                  if (validationError) setValidationError(null);
                  if (healthState.kind !== 'idle') {
                    setHealthState({ kind: 'idle' });
                  }
                }}
                placeholder={DEFAULT_API_BASE_URL}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.urlInput}
              />
              <Text style={styles.helperText}>
                По умолчанию {DEFAULT_API_BASE_URL}. На физическом телефоне
                укажите IP компьютера в локальной сети.
              </Text>
            </View>

            {/* Invite Code (X-Tutor-Invite) */}
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>
                Код приглашения (X-Tutor-Invite)
              </Text>
              <TextInput
                value={inviteInput}
                onChangeText={setInviteInput}
                placeholder="Введите код приглашения (если требуется)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.urlInput}
              />
              <Text style={styles.helperText}>
                Если сервер требует приглашение, код передаётся в заголовке
                X-Tutor-Invite. Оставьте пустым, если доступ открыт.
              </Text>
            </View>

            {validationError ? (
              <View style={styles.errorBox}>
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color={colors.danger}
                />
                <Text style={styles.errorText}>{validationError}</Text>
              </View>
            ) : null}

            {/* Health Check Button */}
            <Pressable
              onPress={handleCheckConnection}
              disabled={healthState.kind === 'checking'}
              style={({ pressed }) => [
                styles.checkBtn,
                pressed && styles.pressed,
              ]}
            >
              {healthState.kind === 'checking' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons
                  name="pulse-outline"
                  size={17}
                  color={colors.primary}
                />
              )}
              <Text style={styles.checkBtnText}>
                {healthState.kind === 'checking'
                  ? 'Проверяем соединение...'
                  : 'Проверить соединение'}
              </Text>
            </Pressable>

            {healthState.kind === 'success' ? (
              <View style={styles.successBox}>
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={colors.primary}
                />
                <Text style={styles.successText}>{healthState.message}</Text>
              </View>
            ) : null}

            {healthState.kind === 'error' ? (
              <View style={styles.errorBox}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={16}
                  color={colors.danger}
                />
                <Text style={styles.errorText}>{healthState.message}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.cancelBtnText}>Отмена</Text>
            </Pressable>

            <Pressable
              onPress={handleSave}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.saveBtn,
                pressed && styles.pressed,
              ]}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={styles.saveBtnText}>Сохранить</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 53, 44, 0.38)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxHeight: '86%',
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.mintBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  bodyScroll: {
    maxHeight: 420,
  },
  bodyContent: {
    gap: spacing.md,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm - 2,
  },
  segmentBtnLiveActive: {
    backgroundColor: colors.primary,
  },
  segmentBtnDemoActive: {
    backgroundColor: colors.sandBg,
  },
  modeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.onPrimary,
  },
  segmentTextDemoActive: {
    color: colors.antiCheatText,
  },
  urlInput: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 14,
    color: colors.textPrimary,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  checkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.softButton,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  checkBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.mintBg,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  successText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.primary,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.sandBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: '#E5CE9E',
    padding: spacing.md,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.antiCheatText,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  saveBtn: {
    flex: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
