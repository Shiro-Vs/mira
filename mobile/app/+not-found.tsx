import React, { useMemo } from 'react';
import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../src/context/ThemeContext';
import type { MiraTheme } from '../src/constants/theme';

export default function NotFoundScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <>
      <Stack.Screen options={{ title: 'Ups' }} />
      <View style={styles.container}>
        <Text style={styles.title}>Esta pantalla no existe.</Text>
        <Link href="/(tabs)" style={styles.link}>
          <Text style={styles.linkText}>Volver a Mira</Text>
        </Link>
      </View>
    </>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
      backgroundColor: theme.colors.bg,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.colors.text,
    },
    link: {
      marginTop: 14,
      paddingVertical: 10,
    },
    linkText: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.colors.accent,
    },
  });
