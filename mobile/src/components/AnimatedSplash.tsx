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
  const hasPlayedIntro = useRef(false);
  const hasPlayedOutro = useRef(false);

  // Fase 1: aparece suavemente y crece un poco
  useEffect(() => {
    if (hasPlayedIntro.current) return;
    hasPlayedIntro.current = true;

    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1.08,
        duration: 950,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [contentOpacity, scale]);

  // Fase 2: cuando la app y fuentes están listas, hace pausa breve y se desvanece
  useEffect(() => {
    if (!ready || hasPlayedOutro.current) return;
    hasPlayedOutro.current = true;

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 1.15,
          duration: 420,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 420,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) onFinish();
      });
    }, 1050);

    return () => clearTimeout(timer);
  }, [ready, scale, containerOpacity, onFinish]);

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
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
      paddingLeft: 7, // compensa el letterSpacing para centrado óptico
    },
  });
