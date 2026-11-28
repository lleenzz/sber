import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { ApiSettingsModal } from './ApiSettingsModal';
import { EurekaLogo } from './EurekaLogo';

export function TeacherTopBar() {
  const router = useRouter();
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);

  return (
    <>
      <View style={styles.topBar}>
        <Pressable
          onLongPress={() => setApiSettingsOpen(true)}
          delayLongPress={600}
          hitSlop={8}
          accessibilityLabel="СоЗнание"
          style={({ pressed }) => pressed && styles.pressed}
        >
          <EurekaLogo />
        </Pressable>

        <Pressable
          onPress={() => router.push('/teacher/profile')}
          hitSlop={8}
          accessibilityLabel="Профиль преподавателя"
          style={({ pressed }) => [
            styles.avatarBtn,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="person-outline" size={18} color={colors.primary} />
        </Pressable>
      </View>

      <ApiSettingsModal
        visible={apiSettingsOpen}
        onClose={() => setApiSettingsOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.softButton,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
});
