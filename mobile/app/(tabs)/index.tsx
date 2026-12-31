import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import {
  CameraView,
  type AvailableLenses,
  type CameraType,
  type FlashMode,
  type LensInfo,
  useCameraPermissions,
} from 'expo-camera';
import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { SpaceSelector } from '../../src/components/SpaceSelector';
import { useMira } from '../../src/context/MiraContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useToast } from '../../src/context/ToastContext';
import type { MiraTheme } from '../../src/constants/theme';
import { triggerMomentPush, uploadMediaToCloudinary } from '../../src/lib/api';
import { supabase } from '../../src/lib/supabase';

interface ZoomPreset {
  id: string;
  label: string;
  zoom: number;
  lensDeviceType?: string;
}

const FLASH_CYCLE: FlashMode[] = ['off', 'on', 'auto'];

export default function CameraScreen() {
  const router = useRouter();
  const [isFocused, setIsFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );
  const { theme } = useTheme();
  const { showToast } = useToast();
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
  const [flash, setFlash] = useState<FlashMode>('off');
  const [showGrid, setShowGrid] = useState(false);
  const [availableLenses, setAvailableLenses] = useState<LensInfo[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('1x');
  const [zoom, setZoom] = useState<number>(0);
  const [selectedLens, setSelectedLens] = useState<string | undefined>(undefined);

  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [linkChallenge, setLinkChallenge] = useState(false);
  const [uploading, setUploading] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  // Construye los presets de zoom detectando los lentes reales del teléfono
  const zoomPresets = useMemo<ZoomPreset[]>(() => {
    if (facing === 'front') {
      return [
        { id: '1x', label: '1x', zoom: 0 },
        { id: '2x', label: '2x', zoom: 0.16 },
      ];
    }

    const ultraWide = availableLenses.find((l) =>
      /ultra\s*wide/i.test(`${l.deviceType} ${l.localizedName}`)
    );
    const wide = availableLenses.find(
      (l) =>
        /wide/i.test(`${l.deviceType} ${l.localizedName}`) &&
        !/ultra/i.test(`${l.deviceType} ${l.localizedName}`)
    );
    const telephoto = availableLenses.find((l) =>
      /telephoto/i.test(`${l.deviceType} ${l.localizedName}`)
    );

    const list: ZoomPreset[] = [];
    if (ultraWide) {
      list.push({ id: '0.5x', label: '0.5x', zoom: 0, lensDeviceType: ultraWide.deviceType });
    }
    list.push({ id: '1x', label: '1x', zoom: 0, lensDeviceType: wide?.deviceType });
    list.push({
      id: '2x',
      label: '2x',
      zoom: telephoto ? 0 : 0.16,
      lensDeviceType: telephoto?.deviceType ?? wide?.deviceType,
    });
    if (!ultraWide) {
      list.push({ id: '3x', label: '3x', zoom: 0.34, lensDeviceType: wide?.deviceType });
    }
    return list;
  }, [availableLenses, facing]);

  const handleAvailableLensesChanged = (event: AvailableLenses) => {
    if (Array.isArray(event.lenses)) {
      setAvailableLenses(event.lenses);
    }
  };

  const handleSelectZoom = async (preset: ZoomPreset) => {
    await Haptics.selectionAsync();
    setSelectedPresetId(preset.id);
    setZoom(preset.zoom);
    setSelectedLens(preset.lensDeviceType);
  };

  const handleCycleFlash = async () => {
    await Haptics.selectionAsync();
    setFlash((prev) => {
      const idx = FLASH_CYCLE.indexOf(prev);
      return FLASH_CYCLE[(idx + 1) % FLASH_CYCLE.length];
    });
  };

  const handleFlipCamera = async () => {
    await Haptics.selectionAsync();
    setFlash('off');
    setSelectedPresetId('1x');
    setZoom(0);
    setSelectedLens(undefined);
    setAvailableLenses([]);
    setFacing((f) => (f === 'back' ? 'front' : 'back'));
  };

  const handleCapture = async () => {
    if (!cameraRef.current) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
      }
    } catch {
      showToast({ type: 'error', title: 'No se pudo tomar la foto' });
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
          showToast({
            type: 'warning',
            title: 'Permiso requerido',
            message: 'Activa el micrófono para grabar notas de voz.',
          });
          return;
        }
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
        setIsRecording(true);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {
      setIsRecording(false);
      showToast({ type: 'error', title: 'Error de audio', message: 'No se pudo grabar la nota de voz.' });
    }
  };

  const handleReset = () => {
    setCapturedUri(null);
    setNote('');
    setAudioUri(null);
  };

  const handleSendMoment = async () => {
    if (!capturedUri || !session?.user) return;
    if (!activeSpace) {
      showToast({
        type: 'warning',
        title: 'Elige un espacio primero',
        message: 'Crea o únete a un grupo en la pestaña Espacios.',
      });
      router.push('/(tabs)/spaces');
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
      setLinkChallenge(false);
      showToast({
        type: 'success',
        title: '¡Mira enviado!',
        message: `Compartido en ${activeSpace.name}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo enviar el momento';
      showToast({ type: 'error', title: 'Error al enviar', message: msg });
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
            <TouchableOpacity style={styles.toolBtn} onPress={handleReset} disabled={uploading}>
              <Ionicons name="close" size={22} color={theme.colors.text} />
            </TouchableOpacity>
            <View style={styles.flex}>
              <SpaceSelector
                spaces={spaces}
                activeSpaceId={activeSpaceId}
                onSelect={setActiveSpaceId}
                compact
              />
            </View>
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
                  size={17}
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
                    {activeChallenge.challenge.emoji}{' '}
                    {linkChallenge ? 'Reto marcado ✓' : activeChallenge.challenge.title}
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

  const flashIcon: 'flash-off-outline' | 'flash' | 'flash-outline' =
    flash === 'off' ? 'flash-off-outline' : flash === 'on' ? 'flash' : 'flash-outline';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Cabecera: selector de grupo + reto semanal opcional */}
      <View style={styles.topHeader}>
        <View style={styles.destRow}>
          <Text style={styles.destLabel}>ENVIAR A</Text>
          {activeSpace ? (
            <Text style={styles.destSummary} numberOfLines={1}>
              {activeSpace.name}
              {linkChallenge && activeChallenge
                ? ` · ${activeChallenge.challenge.emoji} Reto`
                : ''}
            </Text>
          ) : null}
        </View>

        <SpaceSelector
          spaces={spaces}
          activeSpaceId={activeSpaceId}
          onSelect={(id) => {
            setActiveSpaceId(id);
            setLinkChallenge(false);
          }}
        />

        {activeChallenge && (
          <TouchableOpacity
            style={[styles.challengeToggle, linkChallenge && styles.challengeToggleActive]}
            onPress={() => {
              Haptics.selectionAsync();
              setLinkChallenge((v) => !v);
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.challengeToggleText} numberOfLines={1}>
              {activeChallenge.challenge.emoji} {activeChallenge.challenge.title}
            </Text>
            <Ionicons
              name={linkChallenge ? 'checkmark-circle' : 'add-circle-outline'}
              size={17}
              color={linkChallenge ? theme.colors.highlight : theme.colors.textMuted}
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Visor enmarcado con bordes redondeados */}
      <View style={styles.frameWrap}>
        <View style={styles.cameraFrame}>
          {isFocused ? (
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing={facing}
              flash={facing === 'front' ? 'off' : flash}
              zoom={zoom}
              selectedLens={Platform.OS === 'ios' ? selectedLens : undefined}
              onAvailableLensesChanged={handleAvailableLensesChanged}
            />
          ) : (
            <View style={styles.camera} />
          )}

          {/* Grilla 3x3 (#) opcional */}
          {showGrid && (
            <View style={styles.gridOverlay} pointerEvents="none">
              <View style={[styles.gridLineV, { left: '33.33%' }]} />
              <View style={[styles.gridLineV, { left: '66.66%' }]} />
              <View style={[styles.gridLineH, { top: '33.33%' }]} />
              <View style={[styles.gridLineH, { top: '66.66%' }]} />
            </View>
          )}

          {/* Controles discretos dentro del visor: grilla arriba y zoom abajo */}
          <View style={styles.frameTopControls} pointerEvents="box-none">
            <TouchableOpacity
              style={[styles.frameMiniBtn, showGrid && styles.frameMiniBtnActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setShowGrid((g) => !g);
              }}
            >
              <Ionicons
                name="grid-outline"
                size={18}
                color={showGrid ? theme.colors.onAccent : theme.colors.onPhoto}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.zoomBarWrap} pointerEvents="box-none">
            <View style={styles.zoomBar}>
              {zoomPresets.map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    style={[styles.zoomPill, active && styles.zoomPillActive]}
                    onPress={() => handleSelectZoom(preset)}
                  >
                    <Text style={[styles.zoomText, active && styles.zoomTextActive]}>
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </View>

      {/* Barra inferior minimalista: Flash · Disparador · Voltear */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.actionBtn, flash !== 'off' && styles.actionBtnActive]}
          onPress={handleCycleFlash}
        >
          <Ionicons
            name={flashIcon}
            size={22}
            color={flash !== 'off' ? theme.colors.highlight : theme.colors.text}
          />
          {flash === 'auto' && <Text style={styles.flashAutoTag}>A</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.shutterOuter} onPress={handleCapture} activeOpacity={0.82}>
          <View style={styles.shutterInner} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn} onPress={handleFlipCamera}>
          <Ionicons name="camera-reverse-outline" size={23} color={theme.colors.text} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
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
    permText: {
      color: theme.colors.textMuted,
      textAlign: 'center',
      fontSize: 15,
      fontFamily: theme.fonts.regular,
      lineHeight: 22,
    },
    primaryBtn: {
      backgroundColor: theme.colors.accent,
      paddingHorizontal: 24,
      paddingVertical: 14,
      borderRadius: theme.radius.full,
      marginTop: 8,
    },
    primaryBtnText: { color: theme.colors.onAccent, fontFamily: theme.fonts.bold, fontSize: 15 },

    // Cabecera superior
    topHeader: {
      paddingTop: 6,
      paddingBottom: 10,
      gap: 8,
    },
    destRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
    },
    destLabel: {
      color: theme.colors.textMuted,
      fontSize: 11,
      fontFamily: theme.fonts.bold,
      letterSpacing: 1.2,
    },
    destSummary: {
      color: theme.colors.text,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
      maxWidth: '70%',
    },
    challengeToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: 16,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: theme.radius.full,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 8,
    },
    challengeToggleActive: {
      backgroundColor: theme.colors.highlightSoft,
      borderColor: theme.colors.highlight,
    },
    challengeToggleText: {
      color: theme.colors.text,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
      flex: 1,
    },

    // Visor enmarcado
    frameWrap: {
      flex: 1,
      paddingHorizontal: 16,
      justifyContent: 'center',
    },
    cameraFrame: {
      flex: 1,
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    camera: {
      flex: 1,
    },
    gridOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    gridLineV: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 1,
      backgroundColor: theme.colors.overlayBorder,
    },
    gridLineH: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 1,
      backgroundColor: theme.colors.overlayBorder,
    },
    frameTopControls: {
      position: 'absolute',
      top: 12,
      right: 12,
      flexDirection: 'row',
      gap: 8,
    },
    frameMiniBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.colors.overlayMedium,
      justifyContent: 'center',
      alignItems: 'center',
    },
    frameMiniBtnActive: {
      backgroundColor: theme.colors.accent,
    },
    zoomBarWrap: {
      position: 'absolute',
      bottom: 14,
      left: 0,
      right: 0,
      alignItems: 'center',
    },
    zoomBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.colors.overlayMedium,
      padding: 4,
      borderRadius: theme.radius.full,
    },
    zoomPill: {
      minWidth: 38,
      height: 30,
      paddingHorizontal: 8,
      borderRadius: theme.radius.full,
      justifyContent: 'center',
      alignItems: 'center',
    },
    zoomPillActive: {
      backgroundColor: theme.colors.accent,
    },
    zoomText: {
      color: theme.colors.onPhoto,
      fontSize: 12,
      fontFamily: theme.fonts.bold,
    },
    zoomTextActive: {
      color: theme.colors.onAccent,
    },

    // Barra inferior de captura
    bottomBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-evenly',
      paddingVertical: 18,
      paddingHorizontal: 24,
    },
    actionBtn: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
    actionBtnActive: {
      backgroundColor: theme.colors.highlightSoft,
      borderColor: theme.colors.highlight,
    },
    flashAutoTag: {
      position: 'absolute',
      bottom: 6,
      right: 8,
      color: theme.colors.highlight,
      fontSize: 9,
      fontFamily: theme.fonts.extrabold,
    },
    shutterOuter: {
      width: 76,
      height: 76,
      borderRadius: 38,
      borderWidth: 4,
      borderColor: theme.colors.accent,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 4,
    },
    shutterInner: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: theme.colors.accent,
    },

    // Vista previa después de tomar la foto
    previewTopBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 8,
      gap: 8,
    },
    toolBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
    previewImage: {
      flex: 1,
      marginHorizontal: 16,
      borderRadius: 28,
      backgroundColor: theme.colors.surface,
    },
    composerPanel: {
      padding: 16,
      gap: 10,
    },
    noteInput: {
      backgroundColor: theme.colors.surfaceAlt,
      color: theme.colors.text,
      borderRadius: theme.radius.md,
      paddingHorizontal: 16,
      paddingVertical: 13,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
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
    },
    chipBtnRecording: {
      backgroundColor: theme.colors.danger,
    },
    chipBtnActive: {
      backgroundColor: theme.colors.successSurface,
    },
    chipBtnChallenge: {
      backgroundColor: theme.colors.highlightSoft,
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
