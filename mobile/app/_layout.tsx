import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChatsProvider } from '../src/context/ChatsContext';
import { RoleProvider, useRole } from '../src/context/RoleContext';
import { TeacherProvider } from '../src/context/TeacherContext';
import { colors } from '../src/theme/tokens';

function RootNavigator() {
  const { isRoleLoaded } = useRole();

  // Hold Stack mount until AsyncStorage finishes reading onboarding/role flags to prevent Home flicker
  if (!isRoleLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="welcome"
        options={{ headerShown: false, animation: 'fade' }}
      />
      <Stack.Screen name="teacher" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="summary/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="mistakes" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <RoleProvider>
        <ChatsProvider>
          <TeacherProvider>
            <StatusBar style="dark" backgroundColor={colors.background} />
            <RootNavigator />
          </TeacherProvider>
        </ChatsProvider>
      </RoleProvider>
    </SafeAreaProvider>
  );
}
