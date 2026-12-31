import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from './ThemeContext';
import type { MiraTheme } from '../constants/theme';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastPayload {
  type?: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

interface ToastContextValue {
  showToast: (payload: ToastPayload) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [toast, setToast] = useState<(ToastPayload & { type: ToastType }) | null>(null);
  const translateY = useRef(new Animated.Value(-90)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -90,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setToast(null);
    });
  }, [opacity, translateY]);

  const showToast = useCallback(
    (payload: ToastPayload) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      const next = {
        type: payload.type ?? 'info',
        title: payload.title,
        message: payload.message,
        duration: payload.duration ?? 3200,
      };
      setToast(next);

      translateY.setValue(-90);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 85,
          friction: 11,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      timerRef.current = setTimeout(() => {
        hideToast();
      }, next.duration);
    },
    [hideToast, opacity, translateY]
  );

  const tone = useMemo(() => {
    switch (toast?.type) {
      case 'success':
        return {
          icon: 'checkmark-circle' as const,
          color: theme.colors.secondary,
          bg: theme.colors.secondarySoft,
        };
      case 'error':
        return {
          icon: 'alert-circle' as const,
          color: theme.colors.danger,
          bg: theme.colors.dangerSoft,
        };
      case 'warning':
        return {
          icon: 'warning' as const,
          color: theme.colors.highlight,
          bg: theme.colors.highlightSoft,
        };
      default:
        return {
          icon: 'sparkles' as const,
          color: theme.colors.accent,
          bg: theme.colors.accentSoft,
        };
    }
  }, [toast?.type, theme]);

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      {toast && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.wrapper,
            {
              top: Math.max(insets.top, 12) + 8,
              opacity,
              transform: [{ translateY }],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.card}
            onPress={hideToast}
            activeOpacity={0.92}
          >
            <View style={[styles.iconWrap, { backgroundColor: tone.bg }]}>
              <Ionicons name={tone.icon} size={20} color={tone.color} />
            </View>
            <View style={styles.textWrap}>
              <Text style={styles.title} numberOfLines={1}>
                {toast.title}
              </Text>
              {toast.message ? (
                <Text style={styles.message} numberOfLines={2}>
                  {toast.message}
                </Text>
              ) : null}
            </View>
            <Ionicons name="close" size={16} color={theme.colors.textMuted} />
          </TouchableOpacity>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast debe usarse dentro de ToastProvider');
  return ctx;
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    wrapper: {
      position: 'absolute',
      left: 16,
      right: 16,
      zIndex: 1000,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
      shadowColor: theme.colors.text,
      shadowOpacity: 0.12,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    iconWrap: {
      width: 36,
      height: 36,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
    },
    textWrap: {
      flex: 1,
      gap: 2,
    },
    title: {
      color: theme.colors.text,
      fontSize: 14,
      fontFamily: theme.fonts.bold,
    },
    message: {
      color: theme.colors.textMuted,
      fontSize: 13,
      fontFamily: theme.fonts.regular,
      lineHeight: 18,
    },
  });
