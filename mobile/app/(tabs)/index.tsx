import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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
import { useMira } from '../../src/context/MiraContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useToast } from '../../src/context/ToastContext';
import {
  getChallengeIconName,
  getSpaceColorHex,
  getSpaceIconName,
  type MiraTheme,
} from '../../src/constants/theme';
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
    notifyMomentCreated,
  } = useMira();

  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [showGrid, setShowGrid] = useState(false);
  const [availableLenses, setAvailableLenses] = useState<LensInfo[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('1x');
  const [zoom, setZoom] = useState<number>(0);
  const [selectedLens, setSelectedLens] = useState<string | undefined>(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [capturedBase64, setCapturedBase64] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [note, setNote] = useState('');
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [linkChallenge, setLinkChallenge] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const subHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const cameraRef = useRef<CameraView>(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  useEffect(() => {
    if (!isRecording) {
      setRecordSeconds(0);
      return;
    }
    const interval = setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording]);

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
    if (facing === 'front') return;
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

  const handleSelectSpace = (id: string) => {
    setActiveSpaceId(id);
    setLinkChallenge(false);
    setPickerOpen(false);
  };

  const handleToggleChallenge = () => {
    Haptics.selectionAsync();
    setLinkChallenge((v) => !v);
  };

  const handleCapture = async () => {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.75, base64: true });
      if (photo?.uri) {
        setCapturedUri(photo.uri);
        setCapturedBase64(photo.base64 ?? null);
      }
    } catch {
      showToast({ type: 'error', title: 'No se pudo tomar la foto' });
    } finally {
      setCapturing(false);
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

  const handleReset = useCallback(async () => {
    if (isRecording) {
      try {
        await audioRecorder.stop();
      } catch {
        // ignore stop errors on discard
      }
      setIsRecording(false);
    }
    setCapturedUri(null);
    setCapturedBase64(null);
    setNote('');
    setAudioUri(null);
  }, [audioRecorder, isRecording]);

  // Botón Atrás de Android: en vista previa descarta la foto en vez de cerrar la app
  useEffect(() => {
    if (!capturedUri) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!uploading) {
        handleReset();
      }
      return true;
    });
    return () => sub.remove();
  }, [capturedUri, uploading, handleReset]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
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
      const imageUpload = await uploadMediaToCloudinary(capturedUri, 'image', capturedBase64);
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
      notifyMomentCreated();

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

  // Hoja inferior limpia para cambiar de grupo con 1 toque
  const spacePickerModal = (
    <Modal
      visible={pickerOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setPickerOpen(false)}
    >
      <Pressable style={styles.sheetBackdrop} onPress={() => setPickerOpen(false)}>
        <Pressable style={styles.sheetCard} onPress={() => {}}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>¿A qué grupo envías?</Text>

          {spaces.length === 0 ? (
            <View style={styles.sheetEmpty}>
              <Text style={styles.sheetEmptyText}>Aún no tienes espacios creados.</Text>
              <TouchableOpacity
                style={styles.sheetCreateBtn}
                onPress={() => {
                  setPickerOpen(false);
                  router.push('/(tabs)/spaces');
                }}
              >
                <Text style={styles.sheetCreateBtnText}>Crear o unirte a uno</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 8 }}>
              {spaces.map((sp) => {
                const selected = sp.id === activeSpaceId;
                const spColor = getSpaceColorHex(sp.color);
                const spIcon = getSpaceIconName(sp.icon);
                return (
                  <TouchableOpacity
                    key={sp.id}
                    style={[styles.sheetItem, selected && styles.sheetItemActive]}
                    onPress={() => handleSelectSpace(sp.id)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.sheetItemRow}>
                      <View style={[styles.spaceDotIcon, { backgroundColor: spColor }]}>
                        <Ionicons name={spIcon} size={15} color={theme.colors.onPhoto} />
                      </View>
                      <View style={styles.sheetItemLeft}>
                        <Text style={[styles.sheetItemName, selected && { color: spColor }]}>
                          {sp.name}
                        </Text>
                        <Text style={styles.sheetItemMeta}>
                          {sp.members.length} de {sp.max_members} personas
                        </Text>
                      </View>
                    </View>
                    {selected && (
                      <Ionicons name="checkmark-circle" size={22} color={spColor} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );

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
    const activeColorHex = getSpaceColorHex(activeSpace?.color);
    const isKeyboardOpen = keyboardHeight > 0;
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {spacePickerModal}
        <View style={styles.flex}>
          {/* Barra superior limpia: Cerrar · Grupo · Reto */}
          <View style={styles.compactHeader}>
            <TouchableOpacity style={styles.toolBtn} onPress={handleReset} disabled={uploading}>
              <Ionicons name="close" size={22} color={theme.colors.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.spacePill}
              onPress={() => setPickerOpen(true)}
              disabled={uploading}
              activeOpacity={0.8}
            >
              <View style={[styles.headerSpaceBadge, { backgroundColor: activeColorHex }]}>
                <Ionicons
                  name={getSpaceIconName(activeSpace?.icon)}
                  size={13}
                  color={theme.colors.onPhoto}
                />
              </View>
              <Text style={styles.spacePillText} numberOfLines={1}>
                {activeSpace?.name ?? 'Elegir grupo'}
              </Text>
              <Ionicons name="chevron-down" size={15} color={theme.colors.textMuted} />
            </TouchableOpacity>

            {activeChallenge ? (
              <TouchableOpacity
                style={[styles.challengePill, linkChallenge && styles.challengePillActive]}
                onPress={handleToggleChallenge}
                disabled={uploading}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={getChallengeIconName(activeChallenge.challenge.emoji)}
                  size={15}
                  color={linkChallenge ? theme.colors.highlight : theme.colors.textMuted}
                />
                <Text
                  style={[styles.challengePillText, linkChallenge && styles.challengePillTextActive]}
                >
                  {linkChallenge ? 'Reto ✓' : 'Reto'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>

          {/* Foto protagonista con esquinas suaves */}
          <View style={styles.previewFrameWrap}>
            <Image source={{ uri: capturedUri }} style={styles.previewImage} resizeMode="cover" />
            {linkChallenge && activeChallenge && (
              <View style={styles.activeChallengeChip} pointerEvents="none">
                <Ionicons
                  name={getChallengeIconName(activeChallenge.challenge.emoji)}
                  size={13}
                  color={theme.colors.onPhoto}
                />
                <Text style={styles.activeChallengeChipText} numberOfLines={1}>
                  {activeChallenge.challenge.title}
                </Text>
              </View>
            )}
          </View>

          {/* Oscurecimiento suave sobre la foto al abrir el teclado (toca para cerrar teclado) */}
          {isKeyboardOpen && (
            <Pressable
              style={styles.keyboardDimOverlay}
              onPress={() => Keyboard.dismiss()}
            />
          )}

          {/* Compositor inferior: sube pegado encima del teclado */}
          <View
            style={[
              styles.composerPanel,
              isKeyboardOpen && [
                styles.composerFloating,
                { bottom: Math.max(keyboardHeight - 58, 0) },
              ],
            ]}
          >
            {(isRecording || audioUri) && (
              <View style={styles.voiceStatusBar}>
                <View style={styles.voiceStatusLeft}>
                  <Ionicons
                    name={isRecording ? 'radio-button-on' : 'mic'}
                    size={16}
                    color={isRecording ? theme.colors.danger : theme.colors.secondary}
                  />
                  <Text style={styles.voiceStatusText}>
                    {isRecording
                      ? `Grabando nota de voz · ${formatTimer(recordSeconds)}`
                      : 'Nota de voz lista'}
                  </Text>
                </View>

                {isRecording ? (
                  <TouchableOpacity
                    style={styles.voiceStopBtn}
                    onPress={handleToggleVoiceRecord}
                  >
                    <Text style={styles.voiceStopBtnText}>Detener</Text>
                  </TouchableOpacity>
                ) : (
                  !uploading && (
                    <TouchableOpacity onPress={() => setAudioUri(null)}>
                      <Ionicons name="trash-outline" size={18} color={theme.colors.textMuted} />
                    </TouchableOpacity>
                  )
                )}
              </View>
            )}

            <View style={styles.composerRow}>
              <View style={styles.noteInputWrap}>
                <TextInput
                  style={styles.noteInputField}
                  placeholder="Añade una nota..."
                  placeholderTextColor={theme.colors.textMuted}
                  value={note}
                  onChangeText={setNote}
                  maxLength={180}
                  editable={!uploading}
                />
                <TouchableOpacity
                  style={[
                    styles.micInlineBtn,
                    isRecording && styles.micInlineRecording,
                    audioUri && !isRecording && styles.micInlineReady,
                  ]}
                  onPress={handleToggleVoiceRecord}
                  disabled={uploading}
                >
                  <Ionicons
                    name={isRecording ? 'stop' : 'mic-outline'}
                    size={19}
                    color={
                      isRecording
                        ? theme.colors.onPhoto
                        : audioUri
                          ? theme.colors.secondary
                          : theme.colors.textMuted
                    }
                  />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[
                  styles.sendCircleBtn,
                  { backgroundColor: activeColorHex },
                  (uploading || isRecording) && { opacity: 0.6 },
                ]}
                onPress={handleSendMoment}
                disabled={uploading || isRecording}
                activeOpacity={0.85}
              >
                {uploading ? (
                  <ActivityIndicator color={theme.colors.onPhoto} />
                ) : (
                  <Ionicons name="paper-plane" size={20} color={theme.colors.onPhoto} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const flashIcon: 'flash-off-outline' | 'flash' | 'flash-outline' =
    flash === 'off' ? 'flash-off-outline' : flash === 'on' ? 'flash' : 'flash-outline';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {spacePickerModal}

      {/* Una sola fila compacta y minimalista: [ Grupo ▾ ] + [ 🎯 Reto ] */}
      <View style={styles.compactHeader}>
        <TouchableOpacity
          style={styles.spacePill}
          onPress={() => setPickerOpen(true)}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.headerSpaceBadge,
              { backgroundColor: getSpaceColorHex(activeSpace?.color) },
            ]}
          >
            <Ionicons
              name={getSpaceIconName(activeSpace?.icon)}
              size={13}
              color={theme.colors.onPhoto}
            />
          </View>
          <Text style={styles.spacePillText} numberOfLines={1}>
            {activeSpace?.name ?? 'Elegir grupo'}
          </Text>
          <Ionicons name="chevron-down" size={15} color={theme.colors.textMuted} />
        </TouchableOpacity>

        {activeChallenge && (
          <TouchableOpacity
            style={[styles.challengePill, linkChallenge && styles.challengePillActive]}
            onPress={handleToggleChallenge}
            activeOpacity={0.8}
          >
            <Ionicons
              name={getChallengeIconName(activeChallenge.challenge.emoji)}
              size={15}
              color={linkChallenge ? theme.colors.highlight : theme.colors.textMuted}
            />
            <Text
              style={[styles.challengePillText, linkChallenge && styles.challengePillTextActive]}
              numberOfLines={1}
            >
              {linkChallenge ? 'Reto ✓' : 'Reto'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Visor enmarcado amplio con bordes redondeados */}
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

          {/* Aviso sutil dentro del visor si el reto está activado */}
          {linkChallenge && activeChallenge && (
            <View style={styles.activeChallengeChip} pointerEvents="none">
              <Ionicons
                name={getChallengeIconName(activeChallenge.challenge.emoji)}
                size={13}
                color={theme.colors.onPhoto}
              />
              <Text style={styles.activeChallengeChipText} numberOfLines={1}>
                {activeChallenge.challenge.title}
              </Text>
            </View>
          )}

          {/* Grilla arriba a la derecha */}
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

          {/* Zoom abajo centrado */}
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
          style={[
            styles.actionBtn,
            flash !== 'off' && facing === 'back' && styles.actionBtnActive,
            facing === 'front' && { opacity: 0.4 },
          ]}
          onPress={handleCycleFlash}
          disabled={facing === 'front'}
        >
          <Ionicons
            name={facing === 'front' ? 'flash-off-outline' : flashIcon}
            size={22}
            color={flash !== 'off' && facing === 'back' ? theme.colors.highlight : theme.colors.text}
          />
          {flash === 'auto' && facing === 'back' && <Text style={styles.flashAutoTag}>A</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.shutterOuter, capturing && { opacity: 0.6 }]}
          onPress={handleCapture}
          disabled={capturing}
          activeOpacity={0.82}
        >
          <View style={styles.shutterInner} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn} onPress={handleFlipCamera} disabled={capturing}>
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

    // Cabecera compacta de 1 sola fila
    compactHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 12,
      gap: 10,
    },
    spacePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.surfaceAlt,
      paddingLeft: 7,
      paddingRight: 13,
      height: 40,
      borderRadius: theme.radius.full,
      maxWidth: '68%',
    },
    headerSpaceBadge: {
      width: 26,
      height: 26,
      borderRadius: 13,
      justifyContent: 'center',
      alignItems: 'center',
    },
    spacePillText: {
      color: theme.colors.text,
      fontSize: 14,
      fontFamily: theme.fonts.bold,
      flexShrink: 1,
    },
    challengePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 13,
      height: 40,
      borderRadius: theme.radius.full,
    },
    challengePillActive: {
      backgroundColor: theme.colors.highlightSoft,
      borderWidth: 1,
      borderColor: theme.colors.highlight,
    },
    challengeEmoji: { fontSize: 15 },
    challengePillText: {
      color: theme.colors.textMuted,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
    },
    challengePillTextActive: {
      color: theme.colors.highlight,
      fontFamily: theme.fonts.bold,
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
    activeChallengeChip: {
      position: 'absolute',
      top: 12,
      left: 12,
      right: 60,
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.colors.overlayStrong,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
    },
    activeChallengeChipText: {
      color: theme.colors.onPhoto,
      fontSize: 12,
      fontFamily: theme.fonts.semibold,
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
      paddingVertical: 16,
      paddingHorizontal: 24,
    },
    actionBtn: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    actionBtnActive: {
      backgroundColor: theme.colors.highlightSoft,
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

    // Hoja inferior (selector de grupo)
    sheetBackdrop: {
      flex: 1,
      backgroundColor: theme.colors.overlayMedium,
      justifyContent: 'flex-end',
    },
    sheetCard: {
      backgroundColor: theme.colors.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 30,
      gap: 14,
    },
    sheetHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.border,
      alignSelf: 'center',
    },
    sheetTitle: {
      color: theme.colors.text,
      fontSize: 18,
      fontFamily: theme.fonts.bold,
    },
    sheetItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: theme.radius.md,
    },
    sheetItemActive: {
      backgroundColor: theme.colors.accentSoft,
    },
    sheetItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    spaceDotIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      justifyContent: 'center',
      alignItems: 'center',
    },
    sheetItemLeft: { gap: 2 },
    sheetItemName: {
      color: theme.colors.text,
      fontSize: 15,
      fontFamily: theme.fonts.bold,
    },
    sheetItemNameActive: {
      color: theme.colors.accent,
    },
    sheetItemMeta: {
      color: theme.colors.textMuted,
      fontSize: 12,
      fontFamily: theme.fonts.regular,
    },
    sheetEmpty: { alignItems: 'center', gap: 12, paddingVertical: 16 },
    sheetEmptyText: {
      color: theme.colors.textMuted,
      fontSize: 14,
      fontFamily: theme.fonts.regular,
    },
    sheetCreateBtn: {
      backgroundColor: theme.colors.accent,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: theme.radius.full,
    },
    sheetCreateBtnText: {
      color: theme.colors.onAccent,
      fontSize: 14,
      fontFamily: theme.fonts.bold,
    },

    // Vista previa después de tomar la foto
    toolBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    previewFrameWrap: {
      flex: 1,
      marginHorizontal: 16,
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: theme.colors.surface,
    },
    previewImage: {
      width: '100%',
      height: '100%',
    },
    composerPanel: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 14,
      gap: 10,
      zIndex: 20,
    },
    composerFloating: {
      position: 'absolute',
      left: 0,
      right: 0,
      backgroundColor: theme.colors.bg,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
    },
    keyboardDimOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.colors.overlayMedium,
      zIndex: 10,
    },
    voiceStatusBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    voiceStatusLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    voiceStatusText: {
      color: theme.colors.text,
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
    },
    voiceStopBtn: {
      backgroundColor: theme.colors.danger,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: theme.radius.full,
    },
    voiceStopBtnText: {
      color: theme.colors.onPhoto,
      fontSize: 12,
      fontFamily: theme.fonts.bold,
    },
    composerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    noteInputWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.full,
      paddingLeft: 16,
      paddingRight: 6,
      height: 52,
    },
    noteInputField: {
      flex: 1,
      color: theme.colors.text,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
    },
    micInlineBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    micInlineRecording: {
      backgroundColor: theme.colors.danger,
    },
    micInlineReady: {
      backgroundColor: theme.colors.secondarySoft,
    },
    sendCircleBtn: {
      width: 52,
      height: 52,
      borderRadius: 26,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
