import React, { useMemo } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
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
    <View style={[styles.outer, { paddingBottom: Math.max(insets.bottom, 10) + 4 }]}>
      <View style={styles.depthBase}>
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
                accessibilityLabel={meta.label}
                accessibilityState={isFocused ? { selected: true } : {}}
                onPress={onPress}
                activeOpacity={0.82}
                style={[styles.item, isFocused && styles.itemActive]}
              >
                <Ionicons
                  name={isFocused ? meta.iconActive : meta.icon}
                  size={23}
                  color={theme.colors.onPhoto}
                  style={!isFocused ? styles.inactiveIcon : undefined}
                />
              </TouchableOpacity>
            );
          })}
        </View>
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
      paddingHorizontal: 32,
      paddingTop: 6,
    },
    // Base inferior que crea el efecto 3D sutil sin sombra exagerada ni bordes
    depthBase: {
      backgroundColor: theme.colors.navBarDepth,
      borderRadius: theme.radius.full,
      paddingBottom: 4,
    },
    capsule: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      backgroundColor: theme.colors.navBarBg,
      borderRadius: theme.radius.full,
      paddingVertical: 6,
      paddingHorizontal: 8,
    },
    item: {
      width: 52,
      height: 44,
      borderRadius: theme.radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemActive: {
      backgroundColor: theme.colors.accent,
    },
    inactiveIcon: {
      opacity: 0.65,
    },
  });
