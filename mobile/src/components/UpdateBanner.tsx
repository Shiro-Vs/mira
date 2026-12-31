import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import type { MiraTheme } from '../constants/theme';

export function UpdateBanner() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (__DEV__) return;

    let active = true;
    Updates.checkForUpdateAsync()
      .then((res) => {
        if (active && res.isAvailable) {
          setUpdateAvailable(true);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (!updateAvailable) return null;

  const handleApplyUpdate = async () => {
    setUpdating(true);
    try {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {
      setUpdating(false);
    }
  };

  return (
    <View style={[styles.banner, { paddingTop: Math.max(insets.top, 8) + 8 }]}>
      <Ionicons name="sparkles" size={16} color={theme.colors.highlight} />
      <Text style={styles.text}>Nueva actualización de Mira lista</Text>
      <TouchableOpacity style={styles.btn} onPress={handleApplyUpdate} disabled={updating}>
        {updating ? (
          <ActivityIndicator size="small" color={theme.colors.onAccent} />
        ) : (
          <Text style={styles.btnText}>Actualizar</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.colors.highlightSoft,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.highlight,
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 10,
    },
    text: {
      color: theme.colors.text,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
      flex: 1,
    },
    btn: {
      backgroundColor: theme.colors.accent,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
      minWidth: 88,
      alignItems: 'center',
    },
    btnText: {
      color: theme.colors.onAccent,
      fontSize: 12,
      fontFamily: theme.fonts.bold,
    },
  });
