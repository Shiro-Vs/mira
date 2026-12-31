import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, TouchableOpacity, View } from 'react-native';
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

const PADDING = 6;
const PILL_WIDTH = 56;
const PILL_HEIGHT = 44;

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

  const visibleRoutes = useMemo(
    () => state.routes.filter((r) => Boolean(TAB_META[r.name])),
    [state.routes]
  );

  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const stretchX = useRef(new Animated.Value(1)).current;
  const stretchY = useRef(new Animated.Value(1)).current;
  const initialized = useRef(false);

  const activeVisualIndex = Math.max(
    0,
    visibleRoutes.findIndex((r) => r.key === state.routes[state.index]?.key)
  );

  useEffect(() => {
    if (barWidth <= 0 || visibleRoutes.length === 0) return;

    const innerWidth = barWidth - PADDING * 2;
    const slotWidth = innerWidth / visibleRoutes.length;
    const targetX = PADDING + activeVisualIndex * slotWidth + (slotWidth - PILL_WIDTH) / 2;

    if (!initialized.current) {
      initialized.current = true;
      translateX.setValue(targetX);
      return;
    }

    // Deslizamiento líquido: traslación con resorte + estiramiento sutil tipo gota de agua
    Animated.parallel([
      Animated.spring(translateX, {
        toValue: targetX,
        tension: 130,
        friction: 13,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.parallel([
          Animated.timing(stretchX, {
            toValue: 1.24,
            duration: 120,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(stretchY, {
            toValue: 0.88,
            duration: 120,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.spring(stretchX, {
            toValue: 1,
            tension: 180,
            friction: 12,
            useNativeDriver: true,
          }),
          Animated.spring(stretchY, {
            toValue: 1,
            tension: 180,
            friction: 12,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();
  }, [activeVisualIndex, barWidth, visibleRoutes.length, translateX, stretchX, stretchY]);

  return (
    <View style={[styles.outer, { paddingBottom: Math.max(insets.bottom, 10) + 4 }]}>
      <View
        style={styles.capsule}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* Gota líquida coral que se desliza suavemente entre íconos */}
        {barWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.liquidPill,
              {
                transform: [
                  { translateX },
                  { scaleX: stretchX },
                  { scaleY: stretchY },
                ],
              },
            ]}
          />
        )}

        {visibleRoutes.map((route) => {
          const meta = TAB_META[route.name];
          const isFocused = state.routes[state.index]?.key === route.key;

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
              activeOpacity={0.85}
              style={styles.item}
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
    capsule: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.navBarBg,
      borderRadius: theme.radius.full,
      padding: PADDING,
      height: PILL_HEIGHT + PADDING * 2,
    },
    liquidPill: {
      position: 'absolute',
      top: PADDING,
      left: 0,
      width: PILL_WIDTH,
      height: PILL_HEIGHT,
      borderRadius: theme.radius.full,
      backgroundColor: theme.colors.accent,
    },
    item: {
      flex: 1,
      height: PILL_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inactiveIcon: {
      opacity: 0.65,
    },
  });
