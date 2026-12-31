import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Updates from 'expo-updates';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMira } from '../../src/context/MiraContext';
import { useTheme, type ThemePreference } from '../../src/context/ThemeContext';
import { useToast } from '../../src/context/ToastContext';
import { uploadMediaToCloudinary } from '../../src/lib/api';
import type { MiraTheme } from '../../src/constants/theme';

const THEME_OPTIONS: Array<{
  key: ThemePreference;
  label: string;
  icon: 'contrast-outline' | 'sunny-outline' | 'moon-outline';
}> = [
  { key: 'system', label: 'Auto', icon: 'contrast-outline' },
  { key: 'light', label: 'Claro', icon: 'sunny-outline' },
  { key: 'dark', label: 'Oscuro', icon: 'moon-outline' },
];

export default function ProfileScreen() {
  const { session, profile, spaces, updateProfile, signOut } = useMira();
  const { theme, preference, setPreference } = useTheme();
  const { showToast } = useToast();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handlePickAvatar = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast({
          type: 'warning',
          title: 'Permiso requerido',
          message: 'Permite acceso a tus fotos para elegir tu imagen de perfil.',
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
        base64: true,
      });

      const asset = result.assets?.[0];
      if (result.canceled || !asset?.uri) return;

      setUploadingPhoto(true);
      const uploaded = await uploadMediaToCloudinary(asset.uri, 'image', asset.base64);
      await updateProfile({ avatar_url: uploaded.url });
      showToast({
        type: 'success',
        title: 'Foto actualizada',
        message: 'Ya se ve en todos tus grupos.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo subir la foto',
        message: err instanceof Error ? err.message : 'Intenta de nuevo.',
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleStartEditName = () => {
    setNameDraft(profile?.display_name ?? '');
    setEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      showToast({ type: 'warning', title: 'Nombre vacío', message: 'Escribe tu nombre.' });
      return;
    }
    setSavingName(true);
    try {
      await updateProfile({ display_name: trimmed });
      setEditingName(false);
      showToast({ type: 'success', title: 'Nombre actualizado' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error',
        message: err instanceof Error ? err.message : 'No se pudo guardar.',
      });
    } finally {
      setSavingName(false);
    }
  };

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

  const initial = (profile?.display_name?.[0] ?? session?.user.email?.[0] ?? 'M').toUpperCase();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Perfil</Text>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>

        {/* Tarjeta de identidad con foto de perfil + nombre editable */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.avatarWrap}
            onPress={handlePickAvatar}
            disabled={uploadingPhoto}
            activeOpacity={0.85}
          >
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarLetter}>{initial}</Text>
              </View>
            )}

            <View style={styles.cameraBadge}>
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color={theme.colors.onAccent} />
              ) : (
                <Ionicons name="camera" size={15} color={theme.colors.onAccent} />
              )}
            </View>
          </TouchableOpacity>

          {editingName ? (
            <View style={styles.nameEditRow}>
              <TextInput
                style={styles.nameInput}
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Tu nombre"
                placeholderTextColor={theme.colors.textMuted}
                autoFocus
                maxLength={32}
                returnKeyType="done"
                onSubmitEditing={handleSaveName}
              />
              <TouchableOpacity
                style={styles.nameSaveBtn}
                onPress={handleSaveName}
                disabled={savingName}
              >
                {savingName ? (
                  <ActivityIndicator size="small" color={theme.colors.onAccent} />
                ) : (
                  <Ionicons name="checkmark" size={18} color={theme.colors.onAccent} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.nameCancelBtn}
                onPress={() => setEditingName(false)}
              >
                <Ionicons name="close" size={18} color={theme.colors.textMuted} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.nameRow} onPress={handleStartEditName} activeOpacity={0.7}>
              <Text style={styles.name}>{profile?.display_name ?? 'Usuario Mira'}</Text>
              <Ionicons name="pencil-outline" size={15} color={theme.colors.textMuted} />
            </TouchableOpacity>
          )}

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

        {/* Apariencia */}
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
                  activeOpacity={0.85}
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

        {/* Acciones */}
        <View style={styles.actionsGroup}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={handleCheckUpdates}
            disabled={checkingUpdate}
            activeOpacity={0.8}
          >
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={theme.colors.accent} />
            ) : (
              <Ionicons name="cloud-download-outline" size={20} color={theme.colors.accent} />
            )}
            <Text style={styles.updateText}>Buscar actualizaciones</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionRow} onPress={signOut} activeOpacity={0.8}>
            <Ionicons name="log-out-outline" size={20} color={theme.colors.danger} />
            <Text style={styles.logoutText}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.colors.bg },
    header: {
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 10,
    },
    container: { paddingHorizontal: 16, gap: 14, paddingBottom: 32 },
    title: { color: theme.colors.text, fontSize: 28, fontFamily: theme.fonts.extrabold },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 24,
      alignItems: 'center',
      gap: 8,
    },
    avatarWrap: {
      width: 92,
      height: 92,
      marginBottom: 4,
    },
    avatarImg: {
      width: 92,
      height: 92,
      borderRadius: 46,
    },
    avatarFallback: {
      width: 92,
      height: 92,
      borderRadius: 46,
      backgroundColor: theme.colors.accentSoft,
      justifyContent: 'center',
      alignItems: 'center',
    },
    avatarLetter: { color: theme.colors.accent, fontSize: 34, fontFamily: theme.fonts.extrabold },
    cameraBadge: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: theme.colors.accent,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: theme.colors.surface,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 2,
    },
    name: { color: theme.colors.text, fontSize: 21, fontFamily: theme.fonts.bold },
    nameEditRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      width: '100%',
      marginTop: 4,
    },
    nameInput: {
      flex: 1,
      backgroundColor: theme.colors.surfaceAlt,
      color: theme.colors.text,
      borderRadius: theme.radius.md,
      paddingHorizontal: 14,
      height: 42,
      fontSize: 15,
      fontFamily: theme.fonts.medium,
    },
    nameSaveBtn: {
      width: 42,
      height: 42,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.accent,
      justifyContent: 'center',
      alignItems: 'center',
    },
    nameCancelBtn: {
      width: 42,
      height: 42,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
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
    },
    sectionLabel: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.bold },
    segmented: { flexDirection: 'row', gap: 8 },
    segmentBtn: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.colors.surfaceAlt,
      paddingVertical: 11,
      borderRadius: theme.radius.md,
    },
    segmentBtnSelected: {
      backgroundColor: theme.colors.accent,
    },
    segmentText: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.bold },
    segmentTextSelected: { color: theme.colors.onAccent },
    actionsGroup: { gap: 10 },
    actionRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      height: 52,
    },
    updateText: { color: theme.colors.accent, fontFamily: theme.fonts.bold, fontSize: 15 },
    logoutText: { color: theme.colors.danger, fontFamily: theme.fonts.bold, fontSize: 15 },
  });
