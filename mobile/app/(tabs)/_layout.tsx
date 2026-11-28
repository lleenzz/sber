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

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);
  const { role, isRoleLoaded, hasSeenOnboarding } = useRole();

  if (!isRoleLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  if (!hasSeenOnboarding) {
    return <Redirect href="/welcome" />;
  }

  if (role === 'teacher') {
    return <Redirect href="/teacher" />;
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
        name="learn"
        options={{
          title: 'Обучение',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="book"
              inactiveName="book-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'Карта',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="git-network"
              inactiveName="git-network-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Прогресс',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="stats-chart"
              inactiveName="stats-chart-outline"
              color={color}
            />
          ),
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
