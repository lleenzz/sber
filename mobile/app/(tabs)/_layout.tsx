import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii } from '../../src/theme/tokens';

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
    <View style={[styles.pillIndicator, focused && styles.pillIndicatorActive]}>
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

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.borderSubtle,
          borderTopWidth: 1,
          height: 62 + bottomPad,
          paddingTop: 8,
          paddingBottom: bottomPad,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
          marginTop: 4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Чаты',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="chatbubbles"
              inactiveName="chatbubbles-outline"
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
      <Tabs.Screen
        name="mistakes"
        options={{
          title: 'Ошибки',
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="journal"
              inactiveName="journal-outline"
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pillIndicator: {
    width: 56,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillIndicatorActive: {
    backgroundColor: colors.primaryMuted,
  },
});
