import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { SpaceSelector } from '../../src/components/SpaceSelector';
import { Skeleton } from '../../src/components/Skeleton';
import { useMira } from '../../src/context/MiraContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useToast } from '../../src/context/ToastContext';
import {
  getSpaceColorHex,
  getSpaceIconName,
  SPACE_COLOR_OPTIONS,
  SPACE_ICON_OPTIONS,
  type MiraTheme,
  type SpaceColorKey,
  type SpaceIconKey,
} from '../../src/constants/theme';

const QUICK_NUDGES = [
  '¿Qué estás haciendo? 👋',
  'Manda un Mira 📸',
  '¡Falta tu reto semanal! 🔥',
];

const CHALLENGE_EMOJIS = ['🎯', '📸', '☕', '🌅', '🔥', '🍽️', '🎶', '🌙'];

export default function SpacesScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const {
    spaces,
    activeSpace,
    activeSpaceId,
    activeChallenge,
    spacesLoading,
    setActiveSpaceId,
    createSpace,
    updateSpaceAppearance,
    joinSpaceByCode,
    createSpaceChallenge,
    sendNudge,
  } = useMira();

  const [newName, setNewName] = useState('');
  const [maxMembers, setMaxMembers] = useState<number>(4);
  const [newColor, setNewColor] = useState<SpaceColorKey>('coral');
  const [newIcon, setNewIcon] = useState<SpaceIconKey>('heart');

  const [editingStyle, setEditingStyle] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [nudgeMessage, setNudgeMessage] = useState(QUICK_NUDGES[0]);
  const [editingChallenge, setEditingChallenge] = useState(false);
  const [challengeTitle, setChallengeTitle] = useState('');
  const [challengeDesc, setChallengeDesc] = useState('');
  const [challengeEmoji, setChallengeEmoji] = useState('🎯');
  const [busy, setBusy] = useState(false);

  const activeColorHex = getSpaceColorHex(activeSpace?.color);
  const activeIconName = getSpaceIconName(activeSpace?.icon);

  const handleCopyCode = async (code: string) => {
    await Clipboard.setStringAsync(code);
    await Haptics.selectionAsync();
    showToast({
      type: 'success',
      title: 'Código copiado',
      message: `Comparte "${code}" para que se unan a tu espacio.`,
    });
  };

  const handleSendNudge = async () => {
    if (!activeSpace) return;
    setBusy(true);
    try {
      await sendNudge(activeSpace.id, nudgeMessage);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        type: 'success',
        title: '¡Toque enviado! 👋',
        message: `Se notificó a ${activeSpace.name}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo enviar el toque';
      showToast({ type: 'warning', title: 'Espera un momento', message: msg });
    } finally {
      setBusy(false);
    }
  };

  const handlePickExistingAppearance = async (color: string, icon: string) => {
    if (!activeSpace) return;
    await Haptics.selectionAsync();
    try {
      await updateSpaceAppearance(activeSpace.id, color, icon);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo actualizar',
        message: err instanceof Error ? err.message : 'Ejecuta la migración 002 en Supabase.',
      });
    }
  };

  const handleCreateSpace = async () => {
    if (!newName.trim()) {
      showToast({
        type: 'warning',
        title: 'Nombre requerido',
        message: 'Ponle un nombre a tu espacio (ej. "Nosotros" o "Los 4").',
      });
      return;
    }
    setBusy(true);
    try {
      const created = await createSpace(newName.trim(), maxMembers, newColor, newIcon);
      setNewName('');
      showToast({
        type: 'success',
        title: 'Espacio creado',
        message: `Código: ${created.invite_code} (máx. ${created.max_members} personas).`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo crear',
        message: err instanceof Error ? err.message : 'Intenta de nuevo.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveChallenge = async () => {
    if (!activeSpace) return;
    if (!challengeTitle.trim()) {
      showToast({
        type: 'warning',
        title: 'Título requerido',
        message: 'Escribe de qué trata el reto de esta semana.',
      });
      return;
    }
    setBusy(true);
    try {
      await createSpaceChallenge(
        activeSpace.id,
        challengeTitle.trim(),
        challengeDesc.trim(),
        challengeEmoji
      );
      setChallengeTitle('');
      setChallengeDesc('');
      setEditingChallenge(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        type: 'success',
        title: '¡Reto publicado!',
        message: `Se avisó a los miembros de ${activeSpace.name}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error',
        message: err instanceof Error ? err.message : 'No se pudo guardar el reto.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJoinSpace = async () => {
    if (!inviteCode.trim()) return;
    setBusy(true);
    try {
      const joined = await joinSpaceByCode(inviteCode.trim());
      setInviteCode('');
      showToast({
        type: 'success',
        title: '¡Te uniste!',
        message: `Ahora eres parte de "${joined.name}".`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo unir',
        message: err instanceof Error ? err.message : 'Código inválido.',
      });
    } finally {
      setBusy(false);
    }
  };

  const totalMembers = activeSpace?.members.length ?? 0;
  const completedCount = activeChallenge?.completedByUserIds.length ?? 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Espacios</Text>

        <View style={{ marginHorizontal: -16 }}>
          {spacesLoading && spaces.length === 0 ? (
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
              <Skeleton width={116} height={38} borderRadius={999} />
              <Skeleton width={104} height={38} borderRadius={999} />
            </View>
          ) : (
            <SpaceSelector
              spaces={spaces}
              activeSpaceId={activeSpaceId}
              onSelect={(id) => {
                setActiveSpaceId(id);
                setEditingChallenge(false);
                setEditingStyle(false);
              }}
            />
          )}
        </View>

        {spacesLoading && spaces.length === 0 && (
          <View style={styles.card}>
            <Skeleton width="55%" height={24} />
            <Skeleton width="35%" height={14} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Skeleton width={76} height={28} borderRadius={999} />
              <Skeleton width={88} height={28} borderRadius={999} />
            </View>
            <Skeleton width="100%" height={48} borderRadius={16} />
          </View>
        )}

        {activeSpace && (
          <>
            {/* Tarjeta del espacio activo */}
            <View style={styles.card}>
              <View style={styles.spaceHeader}>
                <View style={styles.spaceIdentity}>
                  <TouchableOpacity
                    style={[styles.spaceBadgeLarge, { backgroundColor: activeColorHex }]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setEditingStyle((v) => !v);
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons name={activeIconName} size={22} color={theme.colors.onPhoto} />
                  </TouchableOpacity>
                  <View>
                    <Text style={styles.spaceName}>{activeSpace.name}</Text>
                    <Text style={styles.spaceSub}>
                      {totalMembers} de {activeSpace.max_members} personas
                    </Text>
                  </View>
                </View>

                <View style={styles.headerActions}>
                  <TouchableOpacity
                    style={styles.codePill}
                    onPress={() => handleCopyCode(activeSpace.invite_code)}
                  >
                    <Text style={styles.codeText}>{activeSpace.invite_code}</Text>
                    <Ionicons name="copy-outline" size={14} color={theme.colors.accent} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Selector rápido de color + ícono blanco del grupo */}
              {editingStyle && (
                <View style={styles.stylePanel}>
                  <Text style={styles.sectionMini}>Color del grupo</Text>
                  <View style={styles.colorRow}>
                    {SPACE_COLOR_OPTIONS.map((c) => {
                      const selected = activeSpace.color === c.key;
                      return (
                        <TouchableOpacity
                          key={c.key}
                          style={[
                            styles.colorDot,
                            { backgroundColor: c.hex },
                            selected && styles.colorDotSelected,
                          ]}
                          onPress={() => handlePickExistingAppearance(c.key, activeSpace.icon)}
                        >
                          {selected && (
                            <Ionicons name="checkmark" size={16} color={theme.colors.onPhoto} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.sectionMini}>Ícono del grupo</Text>
                  <View style={styles.iconRow}>
                    {SPACE_ICON_OPTIONS.map((ic) => {
                      const selected = activeSpace.icon === ic;
                      return (
                        <TouchableOpacity
                          key={ic}
                          style={[
                            styles.iconChoice,
                            selected && { backgroundColor: activeColorHex },
                          ]}
                          onPress={() => handlePickExistingAppearance(activeSpace.color, ic)}
                        >
                          <Ionicons
                            name={ic}
                            size={17}
                            color={selected ? theme.colors.onPhoto : theme.colors.text}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={styles.membersRow}>
                {activeSpace.members.map((m) => (
                  <View key={m.user_id} style={styles.memberChip}>
                    <Text style={styles.memberChipText}>
                      {m.profile?.display_name ?? 'Miembro'}
                    </Text>
                  </View>
                ))}
                <TouchableOpacity
                  style={styles.memberChip}
                  onPress={() => setEditingStyle((v) => !v)}
                >
                  <Ionicons name="color-palette-outline" size={13} color={theme.colors.textMuted} />
                </TouchableOpacity>
              </View>

              <Text style={styles.sectionMini}>Enviar un toque rápido</Text>
              <View style={styles.nudgeChips}>
                {QUICK_NUDGES.map((msg) => (
                  <TouchableOpacity
                    key={msg}
                    style={[styles.nudgeChip, nudgeMessage === msg && styles.nudgeChipSelected]}
                    onPress={() => setNudgeMessage(msg)}
                  >
                    <Text style={styles.nudgeChipText}>{msg}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.nudgeBtn, { backgroundColor: activeColorHex }, busy && { opacity: 0.65 }]}
                onPress={handleSendNudge}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color={theme.colors.onPhoto} />
                ) : (
                  <Text style={styles.nudgeBtnText}>Dar un toque 👋</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Reto semanal creado por cualquier miembro */}
            <View style={styles.card}>
              {activeChallenge && !editingChallenge ? (
                <>
                  <View style={styles.challengeTop}>
                    <Text style={styles.challengeEmoji}>{activeChallenge.challenge.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.challengeKicker}>
                        RETO DE LA SEMANA
                        {activeChallenge.createdByName
                          ? ` · POR ${activeChallenge.createdByName.toUpperCase()}`
                          : ''}
                      </Text>
                      <Text style={styles.challengeTitle}>{activeChallenge.challenge.title}</Text>
                    </View>
                    <View style={styles.progressBadge}>
                      <Text style={styles.progressBadgeText}>
                        {completedCount}/{Math.max(totalMembers, 1)}
                      </Text>
                    </View>
                  </View>

                  {activeChallenge.challenge.description ? (
                    <Text style={styles.challengeDesc}>{activeChallenge.challenge.description}</Text>
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { flex: 1 }]}
                      onPress={() => router.push('/(tabs)')}
                    >
                      <Ionicons name="camera-outline" size={18} color={theme.colors.text} />
                      <Text style={styles.secondaryBtnText}>Completar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { paddingHorizontal: 14 }]}
                      onPress={() => {
                        setChallengeTitle(activeChallenge.challenge.title);
                        setChallengeDesc(activeChallenge.challenge.description);
                        setChallengeEmoji(activeChallenge.challenge.emoji);
                        setEditingChallenge(true);
                      }}
                    >
                      <Ionicons name="create-outline" size={18} color={theme.colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.spaceHeader}>
                    <Text style={styles.cardTitle}>
                      {activeChallenge ? 'Cambiar reto de la semana' : 'Crear reto de esta semana'}
                    </Text>
                    {activeChallenge && (
                      <TouchableOpacity onPress={() => setEditingChallenge(false)}>
                        <Text style={styles.cancelLink}>Cancelar</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.nudgeChips}>
                    {CHALLENGE_EMOJIS.map((em) => (
                      <TouchableOpacity
                        key={em}
                        style={[styles.numBtn, challengeEmoji === em && styles.numBtnActive]}
                        onPress={() => setChallengeEmoji(em)}
                      >
                        <Text style={{ fontSize: 16 }}>{em}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <TextInput
                    style={styles.input}
                    placeholder="Ej. Foto del café de hoy o del atardecer"
                    placeholderTextColor={theme.colors.textMuted}
                    value={challengeTitle}
                    onChangeText={setChallengeTitle}
                    maxLength={80}
                  />

                  <TextInput
                    style={styles.input}
                    placeholder="Detalle opcional..."
                    placeholderTextColor={theme.colors.textMuted}
                    value={challengeDesc}
                    onChangeText={setChallengeDesc}
                    maxLength={160}
                  />

                  <TouchableOpacity
                    style={[styles.nudgeBtn, busy && { opacity: 0.65 }]}
                    onPress={handleSaveChallenge}
                    disabled={busy}
                  >
                    <Text style={styles.nudgeBtnText}>Publicar reto para el grupo</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </>
        )}

        {/* Crear nuevo espacio con color e ícono blanco */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Crear nuevo espacio</Text>
          <TextInput
            style={styles.input}
            placeholder="Ej. Ana y yo, Los 4 de siempre..."
            placeholderTextColor={theme.colors.textMuted}
            value={newName}
            onChangeText={setNewName}
          />

          <Text style={styles.sectionMini}>Color</Text>
          <View style={styles.colorRow}>
            {SPACE_COLOR_OPTIONS.map((c) => {
              const selected = newColor === c.key;
              return (
                <TouchableOpacity
                  key={c.key}
                  style={[
                    styles.colorDot,
                    { backgroundColor: c.hex },
                    selected && styles.colorDotSelected,
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setNewColor(c.key);
                  }}
                >
                  {selected && (
                    <Ionicons name="checkmark" size={16} color={theme.colors.onPhoto} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.sectionMini}>Ícono</Text>
          <View style={styles.iconRow}>
            {SPACE_ICON_OPTIONS.map((ic) => {
              const selected = newIcon === ic;
              return (
                <TouchableOpacity
                  key={ic}
                  style={[
                    styles.iconChoice,
                    selected && { backgroundColor: getSpaceColorHex(newColor) },
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setNewIcon(ic);
                  }}
                >
                  <Ionicons
                    name={ic}
                    size={17}
                    color={selected ? theme.colors.onPhoto : theme.colors.text}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.limitRow}>
            <Text style={styles.limitLabel}>Máximo de personas:</Text>
            {[2, 3, 4].map((num) => (
              <TouchableOpacity
                key={num}
                style={[styles.numBtn, maxMembers === num && styles.numBtnActive]}
                onPress={() => setMaxMembers(num)}
              >
                <Text
                  style={[styles.numBtnText, maxMembers === num && styles.numBtnTextActive]}
                >
                  {num}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.secondaryBtn} onPress={handleCreateSpace} disabled={busy}>
            <Text style={styles.secondaryBtnText}>Crear espacio</Text>
          </TouchableOpacity>
        </View>

        {/* Unirse con código */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Unirse con código</Text>
          <View style={styles.joinRow}>
            <TextInput
              style={[styles.input, { flex: 1, textTransform: 'uppercase' }]}
              placeholder="Ej. K7P9QA"
              placeholderTextColor={theme.colors.textMuted}
              value={inviteCode}
              onChangeText={setInviteCode}
              maxLength={6}
              autoCapitalize="characters"
            />
            <TouchableOpacity style={styles.joinBtn} onPress={handleJoinSpace} disabled={busy}>
              <Text style={styles.joinBtnText}>Unirme</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.colors.bg },
    scroll: { padding: 16, gap: 16, paddingBottom: 32 },
    title: { color: theme.colors.text, fontSize: 28, fontFamily: theme.fonts.extrabold },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 16,
      gap: 12,
    },
    cardTitle: { color: theme.colors.text, fontSize: 16, fontFamily: theme.fonts.bold },
    cancelLink: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.medium },
    spaceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    spaceIdentity: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    spaceBadgeLarge: {
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    spaceName: { color: theme.colors.text, fontSize: 20, fontFamily: theme.fonts.extrabold },
    spaceSub: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.regular, marginTop: 1 },
    codePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.colors.accentSoft,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
    },
    codeText: { color: theme.colors.accent, fontFamily: theme.fonts.extrabold, letterSpacing: 1 },
    stylePanel: {
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      padding: 12,
      gap: 10,
    },
    colorRow: {
      flexDirection: 'row',
      gap: 10,
      flexWrap: 'wrap',
    },
    colorDot: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    colorDotSelected: {
      transform: [{ scale: 1.1 }],
    },
    iconRow: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
    },
    iconChoice: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    membersRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
    memberChip: {
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: theme.radius.full,
    },
    memberChipText: { color: theme.colors.text, fontSize: 12, fontFamily: theme.fonts.semibold },
    sectionMini: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.bold, marginTop: 2 },
    nudgeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    nudgeChip: {
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
    },
    nudgeChipSelected: {
      backgroundColor: theme.colors.accentSoft,
    },
    nudgeChipText: { color: theme.colors.text, fontSize: 12, fontFamily: theme.fonts.medium },
    nudgeBtn: {
      backgroundColor: theme.colors.accent,
      borderRadius: theme.radius.md,
      paddingVertical: 14,
      alignItems: 'center',
    },
    nudgeBtnText: { color: theme.colors.onPhoto, fontFamily: theme.fonts.extrabold, fontSize: 15 },
    challengeTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    challengeEmoji: { fontSize: 30 },
    challengeKicker: { color: theme.colors.highlight, fontSize: 11, fontFamily: theme.fonts.extrabold },
    challengeTitle: { color: theme.colors.text, fontSize: 17, fontFamily: theme.fonts.bold },
    challengeDesc: { color: theme.colors.textMuted, fontSize: 14, fontFamily: theme.fonts.regular, lineHeight: 20 },
    progressBadge: {
      backgroundColor: theme.colors.secondarySoft,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: theme.radius.full,
    },
    progressBadgeText: { color: theme.colors.secondary, fontFamily: theme.fonts.extrabold, fontSize: 13 },
    secondaryBtn: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      paddingVertical: 13,
    },
    secondaryBtnText: { color: theme.colors.text, fontFamily: theme.fonts.bold, fontSize: 14 },
    input: {
      backgroundColor: theme.colors.surfaceAlt,
      color: theme.colors.text,
      borderRadius: theme.radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
    },
    limitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    limitLabel: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.medium, marginRight: 4 },
    numBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    numBtnActive: {
      backgroundColor: theme.colors.accent,
    },
    numBtnText: { color: theme.colors.text, fontFamily: theme.fonts.bold },
    numBtnTextActive: { color: theme.colors.onAccent },
    joinRow: { flexDirection: 'row', gap: 8 },
    joinBtn: {
      backgroundColor: theme.colors.accent,
      paddingHorizontal: 18,
      borderRadius: theme.radius.md,
      justifyContent: 'center',
    },
    joinBtnText: { color: theme.colors.onAccent, fontFamily: theme.fonts.bold },
  });
