import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMira } from '../../src/context/MiraContext';
import { useTheme, type ThemePreference } from '../../src/context/ThemeContext';
import { useToast } from '../../src/context/ToastContext';
import type { MiraTheme } from '../../src/constants/theme';

const THEME_OPTIONS: Array<{ key: ThemePreference; label: string; icon: 'contrast-outline' | 'sunny-outline' | 'moon-outline' }> = [
  { key: 'system', label: 'Auto', icon: 'contrast-outline' },
  { key: 'light', label: 'Claro', icon: 'sunny-outline' },
  { key: 'dark', label: 'Oscuro', icon: 'moon-outline' },
];

export default function ProfileScreen() {
  const { session, profile, spaces, signOut } = useMira();
  const { theme, preference, setPreference } = useTheme();
  const { showToast } = useToast();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleCheckUpdates = async () => {
    if (__DEV__) {
      showToast({
        type: 'info',
        title: 'Modo desarrollo',
        message: 'Las actualizaciones OTA funcionan en el APK compilado.',
      });
      return;
    }
    setCheckingUpdate(true);
    try {
      const res = await Updates.checkForUpdateAsync();
      if (res.isAvailable) {
        await Updates.fetchUpdateAsync();
        await Updates.reloadAsync();
      } else {
        showToast({ type: 'success', title: 'Todo al día', message: 'Ya tienes la última versión de Mira.' });
      }
    } catch {
      showToast({ type: 'error', title: 'Error', message: 'No se pudo comprobar si hay actualizaciones.' });
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Perfil</Text>

        <View style={styles.card}>
          <View style={styles.avatar}>
            <Text style={styles.avatarLetter}>
              {(profile?.display_name?.[0] ?? session?.user.email?.[0] ?? 'M').toUpperCase()}
            </Text>
          </View>
          <Text style={styles.name}>{profile?.display_name ?? 'Usuario Mira'}</Text>
          <Text style={styles.email}>{session?.user.email}</Text>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNum}>{spaces.length}</Text>
              <Text style={styles.statLabel}>Espacios</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statNum}>{profile?.expo_push_token ? 'Activas' : 'Pendiente'}</Text>
              <Text style={styles.statLabel}>Notificaciones</Text>
            </View>
          </View>
        </View>

        <View style={styles.themeCard}>
          <Text style={styles.sectionLabel}>Apariencia</Text>
          <View style={styles.segmented}>
            {THEME_OPTIONS.map((opt) => {
              const selected = preference === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.segmentBtn, selected && styles.segmentBtnSelected]}
                  onPress={() => setPreference(opt.key)}
                >
                  <Ionicons
                    name={opt.icon}
                    size={16}
                    color={selected ? theme.colors.onAccent : theme.colors.textMuted}
                  />
                  <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <TouchableOpacity
          style={styles.updateBtn}
          onPress={handleCheckUpdates}
          disabled={checkingUpdate}
        >
          {checkingUpdate ? (
            <ActivityIndicator size="small" color={theme.colors.accent} />
          ) : (
            <Ionicons name="cloud-download-outline" size={20} color={theme.colors.accent} />
          )}
          <Text style={styles.updateText}>Buscar actualizaciones</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={signOut}>
          <Ionicons name="log-out-outline" size={20} color={theme.colors.danger} />
          <Text style={styles.logoutText}>Cerrar sesión</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.colors.bg },
    container: { flex: 1, padding: 20, gap: 16 },
    title: { color: theme.colors.text, fontSize: 28, fontFamily: theme.fonts.extrabold },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 24,
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    avatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: theme.colors.accentSoft,
      borderWidth: 2,
      borderColor: theme.colors.accent,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 4,
    },
    avatarLetter: { color: theme.colors.accent, fontSize: 28, fontFamily: theme.fonts.extrabold },
    name: { color: theme.colors.text, fontSize: 20, fontFamily: theme.fonts.bold },
    email: { color: theme.colors.textMuted, fontSize: 14, fontFamily: theme.fonts.regular },
    statsRow: {
      flexDirection: 'row',
      gap: 12,
      marginTop: 14,
      width: '100%',
    },
    statBox: {
      flex: 1,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      padding: 12,
      alignItems: 'center',
    },
    statNum: { color: theme.colors.text, fontSize: 16, fontFamily: theme.fonts.extrabold },
    statLabel: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.medium, marginTop: 2 },
    themeCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 16,
      gap: 10,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    sectionLabel: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.bold },
    segmented: {
      flexDirection: 'row',
      gap: 8,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.colors.surfaceAlt,
      paddingVertical: 10,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    segmentBtnSelected: {
      backgroundColor: theme.colors.accent,
      borderColor: theme.colors.accent,
    },
    segmentText: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.bold },
    segmentTextSelected: { color: theme.colors.onAccent },
    updateBtn: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      paddingVertical: 15,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    updateText: { color: theme.colors.accent, fontFamily: theme.fonts.bold, fontSize: 15 },
    logoutBtn: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      paddingVertical: 15,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    logoutText: { color: theme.colors.danger, fontFamily: theme.fonts.bold, fontSize: 15 },
  });
