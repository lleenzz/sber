import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRole } from '../../src/context/RoleContext';
import { colors } from '../../src/theme/tokens';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function TabIcon({
  focused,
  activeName,
  inactiveName,
  color,
}: {
  focused: boolean;
  activeName: IoniconName;
  inactiveName: IoniconName;
  color: string;
}) {
  return (
    <View style={[styles.iconBox, focused && styles.iconBoxActive]}>
      <Ionicons
        name={focused ? activeName : inactiveName}
        size={20}
        color={color}
      />
    </View>
  );
}

export default function TeacherTabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);
  const { isRoleLoaded, hasSeenOnboarding } = useRole();

  if (!isRoleLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  if (!hasSeenOnboarding) {
    return <Redirect href="/welcome" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.tabActiveTint,
        tabBarInactiveTintColor: colors.tabInactiveTint,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 68 + insets.bottom,
          paddingTop: 8,
          paddingBottom: bottomPad,
          elevation: 0,
        },
        tabBarItemStyle: {
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
          marginBottom: 0,
          lineHeight: 14,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Главная',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="home"
              inactiveName="home-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="builder"
        options={{
          title: 'Конструктор',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="layers"
              inactiveName="layers-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Библиотека',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="folder-open"
              inactiveName="folder-open-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Календарь',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="calendar"
              inactiveName="calendar-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Профиль',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="person"
              inactiveName="person-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconBox: {
    width: 38,
    height: 30,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: colors.tabActiveBg,
  },
});
