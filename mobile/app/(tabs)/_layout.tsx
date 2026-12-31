import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Tabs } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../../src/context/ThemeContext';
import type { MiraTheme } from '../../src/constants/theme';

const TAB_META: Record<
  string,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconActive: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: { label: 'Cámara', icon: 'camera-outline', iconActive: 'camera' },
  calendar: { label: 'Calendario', icon: 'calendar-outline', iconActive: 'calendar' },
  spaces: { label: 'Espacios', icon: 'people-outline', iconActive: 'people' },
  profile: { label: 'Perfil', icon: 'person-outline', iconActive: 'person' },
};

interface FloatingTabBarProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string }>;
  };
  navigateToTab: (routeKey: string) => void;
  insets: { bottom: number };
}

function FloatingTabBar({ state, navigateToTab, insets }: FloatingTabBarProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View
      style={[
        styles.outer,
        { paddingBottom: Math.max(insets.bottom, 10) + 4 },
      ]}
    >
      <View style={styles.capsule}>
        {state.routes.map((route, index) => {
          const meta = TAB_META[route.name];
          if (!meta) return null;

          const isFocused = state.index === index;

          const onPress = () => {
            if (!isFocused) {
              Haptics.selectionAsync();
              navigateToTab(route.key);
            }
          };

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              onPress={onPress}
              activeOpacity={0.8}
              style={[styles.item, isFocused && styles.itemActive]}
            >
              <Ionicons
                name={isFocused ? meta.iconActive : meta.icon}
                size={21}
                color={isFocused ? theme.colors.accent : theme.colors.textMuted}
              />
              {isFocused && (
                <Text style={styles.label} numberOfLines={1}>
                  {meta.label}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Cámara' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendario' }} />
      <Tabs.Screen name="spaces" options={{ title: 'Espacios' }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    outer: {
      backgroundColor: theme.colors.bg,
      paddingHorizontal: 18,
      paddingTop: 6,
    },
    capsule: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.full,
      padding: 6,
      borderWidth: 1,
      borderColor: theme.colors.border,
      shadowColor: theme.colors.text,
      shadowOpacity: 0.08,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 4 },
      elevation: 4,
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      height: 44,
      paddingHorizontal: 15,
      borderRadius: theme.radius.full,
    },
    itemActive: {
      backgroundColor: theme.colors.accentSoft,
      paddingHorizontal: 16,
    },
    label: {
      color: theme.colors.accent,
      fontSize: 13,
      fontFamily: theme.fonts.bold,
    },
  });
