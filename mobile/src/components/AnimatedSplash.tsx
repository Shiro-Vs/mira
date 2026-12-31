import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import type { MiraTheme } from '../constants/theme';
import { MiraLogo } from './MiraLogo';

interface AnimatedSplashProps {
  ready: boolean;
  onFinish: () => void;
}

export function AnimatedSplash({ ready, onFinish }: AnimatedSplashProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const scale = useRef(new Animated.Value(0.84)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  // Fase 1: aparece suavemente y crece un poco
  useEffect(() => {
    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1.08,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [contentOpacity, scale]);

  // Fase 2: cuando la app y fuentes están listas, pausa breve y fade-out limpio
  useEffect(() => {
    if (!ready) return;

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 1.15,
          duration: 380,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 380,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        onFinishRef.current();
      });
    }, 950);

    return () => clearTimeout(timer);
  }, [ready, scale, containerOpacity]);

  return (
    <Animated.View pointerEvents="none" style={[styles.container, { opacity: containerOpacity }]}>
      <Animated.View style={[styles.center, { opacity: contentOpacity, transform: [{ scale }] }]}>
        <MiraLogo size={108} />
        <Text style={styles.wordmark}>MIRA</Text>
      </Animated.View>
    </Animated.View>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 999,
      backgroundColor: theme.colors.bg,
      justifyContent: 'center',
      alignItems: 'center',
    },
    center: {
      alignItems: 'center',
      gap: 18,
    },
    wordmark: {
      color: theme.colors.text,
      fontSize: 30,
      fontFamily: theme.fonts.extrabold,
      letterSpacing: 7,
      paddingLeft: 7,
    },
  });
