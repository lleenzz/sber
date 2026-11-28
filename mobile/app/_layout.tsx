import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChatsProvider } from '../src/context/ChatsContext';
import { RoleProvider } from '../src/context/RoleContext';
import { TeacherProvider } from '../src/context/TeacherContext';
import { colors } from '../src/theme/tokens';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <RoleProvider>
        <ChatsProvider>
          <TeacherProvider>
            <StatusBar style="dark" backgroundColor={colors.background} />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
                animation: 'slide_from_right',
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="teacher" options={{ headerShown: false }} />
              <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
              <Stack.Screen
                name="summary/[id]"
                options={{ headerShown: false }}
              />
              <Stack.Screen name="mistakes" options={{ headerShown: false }} />
            </Stack>
          </TeacherProvider>
        </ChatsProvider>
      </RoleProvider>
    </SafeAreaProvider>
  );
}
