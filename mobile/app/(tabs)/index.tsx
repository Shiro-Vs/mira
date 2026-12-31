import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, type CameraType, useCameraPermissions } from 'expo-camera';
import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { SpaceSelector } from '../../src/components/SpaceSelector';
import { useMira } from '../../src/context/MiraContext';
import { useTheme } from '../../src/context/ThemeContext';
import type { MiraTheme } from '../../src/constants/theme';
import { triggerMomentPush, uploadMediaToCloudinary } from '../../src/lib/api';
import { supabase } from '../../src/lib/supabase';

export default function CameraScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const {
    session,
    spaces,
    activeSpace,
    activeSpaceId,
    activeChallenge,
    setActiveSpaceId,
    refreshActiveChallenge,
  } = useMira();

  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [linkChallenge, setLinkChallenge] = useState(false);
  const [uploading, setUploading] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const handleCapture = async () => {
    if (!cameraRef.current) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
      }
    } catch {
      Alert.alert('Error', 'No se pudo tomar la foto.');
    }
  };

  const handleToggleVoiceRecord = async () => {
    try {
      if (isRecording) {
        await audioRecorder.stop();
        setIsRecording(false);
        if (audioRecorder.uri) {
          setAudioUri(audioRecorder.uri);
        }
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permiso requerido', 'Activa el micrófono para grabar notas de voz.');
          return;
        }
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
        setIsRecording(true);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {
      setIsRecording(false);
      Alert.alert('Error de audio', 'No se pudo grabar la nota de voz.');
    }
  };

  const handleReset = () => {
    setCapturedUri(null);
    setNote('');
    setAudioUri(null);
    setLinkChallenge(false);
  };

  const handleSendMoment = async () => {
    if (!capturedUri || !session?.user) return;
    if (!activeSpace) {
      Alert.alert('Elige un espacio', 'Crea o únete a un espacio en la pestaña Espacios.', [
        { text: 'Ir a Espacios', onPress: () => router.push('/(tabs)/spaces') },
        { text: 'Cancelar', style: 'cancel' },
      ]);
      return;
    }

    setUploading(true);
    try {
      const imageUpload = await uploadMediaToCloudinary(capturedUri, 'image');
      let audioUpload: { url: string; publicId: string } | null = null;

      if (audioUri) {
        audioUpload = await uploadMediaToCloudinary(audioUri, 'video');
      }

      const { error } = await supabase.from('moments').insert({
        space_id: activeSpace.id,
        author_id: session.user.id,
        space_challenge_id: linkChallenge && activeChallenge ? activeChallenge.id : null,
        image_url: imageUpload.url,
        image_public_id: imageUpload.publicId,
        audio_url: audioUpload?.url ?? null,
        audio_public_id: audioUpload?.publicId ?? null,
        note: note.trim() || null,
        ai_status: 'pending',
      });

      if (error) throw error;

      triggerMomentPush({
        spaceId: activeSpace.id,
        spaceName: activeSpace.name,
        note: note.trim() || undefined,
      });

      if (linkChallenge) {
        refreshActiveChallenge(activeSpace.id);
      }

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      handleReset();
      Alert.alert('¡Enviado!', `Tu Mira se compartió en ${activeSpace.name}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo enviar el momento';
      Alert.alert('Error al enviar', msg);
    } finally {
      setUploading(false);
    }
  };

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.colors.accent} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center}>
        <Ionicons name="camera-outline" size={52} color={theme.colors.accent} />
        <Text style={styles.permTitle}>Activa tu cámara</Text>
        <Text style={styles.permText}>
          Mira abre directo en la cámara para que compartir un momento tome segundos.
        </Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
          <Text style={styles.primaryBtnText}>Dar permiso</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (capturedUri) {
    return (
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.previewTopBar}>
            <TouchableOpacity style={styles.previewCloseBtn} onPress={handleReset} disabled={uploading}>
              <Ionicons name="close" size={22} color={theme.colors.text} />
            </TouchableOpacity>
            <SpaceSelector
              spaces={spaces}
              activeSpaceId={activeSpaceId}
              onSelect={setActiveSpaceId}
              compact
            />
          </View>

          <Image source={{ uri: capturedUri }} style={styles.previewImage} resizeMode="cover" />

          <View style={styles.composerPanel}>
            <TextInput
              style={styles.noteInput}
              placeholder="Agrega una nota opcional..."
              placeholderTextColor={theme.colors.textMuted}
              value={note}
              onChangeText={setNote}
              maxLength={180}
            />

            <View style={styles.composerActions}>
              <TouchableOpacity
                style={[
                  styles.chipBtn,
                  isRecording && styles.chipBtnRecording,
                  audioUri && !isRecording && styles.chipBtnActive,
                ]}
                onPress={handleToggleVoiceRecord}
              >
                <Ionicons
                  name={isRecording ? 'stop' : audioUri ? 'checkmark-circle' : 'mic'}
                  size={18}
                  color={
                    isRecording
                      ? theme.colors.onPhoto
                      : audioUri
                        ? theme.colors.secondary
                        : theme.colors.text
                  }
                />
                <Text
                  style={[
                    styles.chipBtnText,
                    isRecording && styles.chipBtnTextOnDark,
                    audioUri && !isRecording && styles.chipBtnTextSuccess,
                  ]}
                >
                  {isRecording ? 'Detener audio' : audioUri ? 'Voz lista' : 'Nota de voz'}
                </Text>
              </TouchableOpacity>

              {activeChallenge && (
                <TouchableOpacity
                  style={[styles.chipBtn, linkChallenge && styles.chipBtnChallenge]}
                  onPress={() => setLinkChallenge((v) => !v)}
                >
                  <Text style={styles.chipBtnText}>
                    {activeChallenge.challenge.emoji} Reto semanal
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[styles.sendBtn, uploading && { opacity: 0.65 }]}
              onPress={handleSendMoment}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator color={theme.colors.onAccent} />
              ) : (
                <>
                  <Ionicons name="paper-plane" size={18} color={theme.colors.onAccent} />
                  <Text style={styles.sendBtnText}>
                    Enviar a {activeSpace?.name ?? 'tu espacio'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView ref={cameraRef} style={styles.camera} facing={facing} />
      <SafeAreaView style={styles.cameraOverlay} pointerEvents="box-none">
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <SpaceSelector
              spaces={spaces}
              activeSpaceId={activeSpaceId}
              onSelect={setActiveSpaceId}
              compact
              onCamera
            />
          </View>
          <TouchableOpacity
            style={styles.iconCircle}
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
          >
            <Ionicons name="camera-reverse-outline" size={22} color={theme.colors.onPhoto} />
          </TouchableOpacity>
        </View>

        <View style={styles.bottomControls}>
          {activeChallenge && (
            <View style={styles.challengeBanner}>
              <Text style={styles.challengeBannerText} numberOfLines={1}>
                {activeChallenge.challenge.emoji} Reto: {activeChallenge.challenge.title}
              </Text>
            </View>
          )}

          <TouchableOpacity style={styles.shutterOuter} onPress={handleCapture} activeOpacity={0.85}>
            <View style={styles.shutterInner} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    container: { flex: 1, backgroundColor: theme.colors.bg },
    center: {
      flex: 1,
      backgroundColor: theme.colors.bg,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 28,
      gap: 12,
    },
    permTitle: { color: theme.colors.text, fontSize: 22, fontFamily: theme.fonts.bold },
    permText: { color: theme.colors.textMuted, textAlign: 'center', fontSize: 15, fontFamily: theme.fonts.regular, lineHeight: 22 },
    primaryBtn: {
      backgroundColor: theme.colors.accent,
      paddingHorizontal: 24,
      paddingVertical: 14,
      borderRadius: theme.radius.full,
      marginTop: 8,
    },
    primaryBtnText: { color: theme.colors.onAccent, fontFamily: theme.fonts.bold, fontSize: 15 },
    camera: { flex: 1 },
    cameraOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: 'space-between',
      paddingVertical: 12,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingRight: 14,
      gap: 8,
    },
    iconCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.colors.overlayMedium,
      justifyContent: 'center',
      alignItems: 'center',
    },
    previewCloseBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.surfaceAlt,
      borderWidth: 1,
      borderColor: theme.colors.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
    bottomControls: {
      alignItems: 'center',
      gap: 16,
      paddingBottom: 14,
    },
    challengeBanner: {
      backgroundColor: theme.colors.overlayStrong,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      borderWidth: 1,
      borderColor: theme.colors.overlayBorder,
      maxWidth: '86%',
    },
    challengeBannerText: {
      color: theme.colors.onPhoto,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
    },
    shutterOuter: {
      width: 78,
      height: 78,
      borderRadius: 39,
      borderWidth: 4,
      borderColor: theme.colors.onPhoto,
      justifyContent: 'center',
      alignItems: 'center',
    },
    shutterInner: {
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: theme.colors.onPhoto,
    },
    previewTopBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 8,
    },
    previewImage: {
      flex: 1,
      marginHorizontal: 14,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
    },
    composerPanel: {
      padding: 16,
      gap: 10,
    },
    noteInput: {
      backgroundColor: theme.colors.surface,
      color: theme.colors.text,
      borderRadius: theme.radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    composerActions: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
    },
    chipBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    chipBtnRecording: {
      backgroundColor: theme.colors.danger,
      borderColor: theme.colors.danger,
    },
    chipBtnActive: {
      backgroundColor: theme.colors.successSurface,
      borderColor: theme.colors.secondary,
    },
    chipBtnChallenge: {
      backgroundColor: theme.colors.highlightSoft,
      borderColor: theme.colors.highlight,
    },
    chipBtnText: {
      color: theme.colors.text,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
    },
    chipBtnTextOnDark: {
      color: theme.colors.onPhoto,
    },
    chipBtnTextSuccess: {
      color: theme.colors.secondary,
    },
    sendBtn: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.accent,
      paddingVertical: 15,
      borderRadius: theme.radius.md,
    },
    sendBtnText: {
      color: theme.colors.onAccent,
      fontFamily: theme.fonts.bold,
      fontSize: 16,
    },
  });
