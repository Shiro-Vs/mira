import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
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
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { SpaceSelector } from '../../src/components/SpaceSelector';
import { Skeleton } from '../../src/components/Skeleton';
import { useMira } from '../../src/context/MiraContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useToast } from '../../src/context/ToastContext';
import {
  CHALLENGE_ICON_OPTIONS,
  getChallengeIconName,
  getSpaceColorHex,
  getSpaceIconName,
  SPACE_COLOR_OPTIONS,
  SPACE_ICON_OPTIONS,
  type ChallengeIconKey,
  type MiraTheme,
  type SpaceColorKey,
  type SpaceIconKey,
} from '../../src/constants/theme';
import type { ChallengeDurationType } from '../../src/types/mira';

const QUICK_NUDGES = [
  '¿Qué estás haciendo?',
  'Manda un Mira',
  '¡Falta tu reto!',
];

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function formatShortDate(date: Date): string {
  return `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
}

function getDurationPreview(type: ChallengeDurationType): string {
  const now = new Date();
  if (type === 'weekly') {
    const end = new Date(now.getTime() + 7 * 86400000);
    return `${formatShortDate(now)} → ${formatShortDate(end)}`;
  }
  if (type === 'monthly') {
    const end = new Date(now.getTime() + 30 * 86400000);
    return `${formatShortDate(now)} → ${formatShortDate(end)}`;
  }
  return 'Sin fecha límite';
}

const DURATION_OPTIONS: Array<{ key: ChallengeDurationType; label: string }> = [
  { key: 'weekly', label: 'Semanal' },
  { key: 'monthly', label: 'Mensual' },
  { key: 'indefinite', label: 'Indefinido' },
];

function formatChallengeDurationLabel(
  durationType: ChallengeDurationType,
  endsAt: string | null
): string {
  if (durationType === 'indefinite' || !endsAt) return 'SIN FECHA LÍMITE';
  const end = new Date(endsAt);
  const base = durationType === 'monthly' ? 'MENSUAL' : 'SEMANAL';
  return `${base} · HASTA EL ${formatShortDate(end).toUpperCase()}`;
}

type SheetMode = null | 'add_space' | 'edit_style' | 'edit_challenge';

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

  const [sheet, setSheet] = useState<SheetMode>(null);
  const [addTab, setAddTab] = useState<'create' | 'join'>('create');

  // Crear grupo
  const [newName, setNewName] = useState('');
  const [maxMembers, setMaxMembers] = useState<number>(4);
  const [newColor, setNewColor] = useState<SpaceColorKey>('coral');
  const [newIcon, setNewIcon] = useState<SpaceIconKey>('heart');

  // Unirse con código
  const [inviteCode, setInviteCode] = useState('');

  // Toque
  const [nudgeMessage, setNudgeMessage] = useState(QUICK_NUDGES[0]);

  // Reto
  const [challengeTitle, setChallengeTitle] = useState('');
  const [challengeDesc, setChallengeDesc] = useState('');
  const [challengeIcon, setChallengeIcon] = useState<ChallengeIconKey>('sparkles');
  const [challengeDuration, setChallengeDuration] = useState<ChallengeDurationType>('weekly');

  const [busy, setBusy] = useState(false);

  const activeColorHex = getSpaceColorHex(activeSpace?.color);
  const activeIconName = getSpaceIconName(activeSpace?.icon);
  const totalMembers = activeSpace?.members.length ?? 0;
  const completedCount = activeChallenge?.completedByUserIds.length ?? 0;

  const openAddSheet = (tab: 'create' | 'join' = 'create') => {
    setAddTab(tab);
    setSheet('add_space');
  };

  const openChallengeSheet = () => {
    setChallengeTitle(activeChallenge?.challenge.title ?? '');
    setChallengeDesc(activeChallenge?.challenge.description ?? '');
    setChallengeIcon(getChallengeIconName(activeChallenge?.challenge.emoji));
    setChallengeDuration(activeChallenge?.duration_type ?? 'weekly');
    setSheet('edit_challenge');
  };

  const handleCopyCode = async (code: string) => {
    await Clipboard.setStringAsync(code);
    showToast({
      type: 'success',
      title: 'Código copiado',
      message: `Compártelo para invitar: ${code}`,
    });
  };

  const handleSendNudge = async () => {
    if (!activeSpace) return;
    setBusy(true);
    try {
      await sendNudge(activeSpace.id, nudgeMessage);
      showToast({
        type: 'success',
        title: '¡Toque enviado! 👋',
        message: `Avisamos a ${activeSpace.name}.`,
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
        message: 'Ponle un nombre a tu grupo (ej. "Nosotros" o "Los 4").',
      });
      return;
    }
    setBusy(true);
    try {
      const created = await createSpace(newName.trim(), maxMembers, newColor, newIcon);
      setNewName('');
      setSheet(null);
      showToast({
        type: 'success',
        title: 'Grupo creado',
        message: `Código de invitación: ${created.invite_code}`,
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

  const handleJoinSpace = async () => {
    if (!inviteCode.trim()) return;
    setBusy(true);
    try {
      const joined = await joinSpaceByCode(inviteCode.trim());
      setInviteCode('');
      setSheet(null);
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
        challengeIcon,
        challengeDuration
      );
      setSheet(null);
      showToast({
        type: 'success',
        title: '¡Reto publicado!',
        message: `Se avisó a ${activeSpace.name}.`,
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Cabecera limpia: título + botón "+" */}
      <View style={styles.header}>
        <Text style={styles.title}>Espacios</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => openAddSheet('create')}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={22} color={theme.colors.onAccent} />
        </TouchableOpacity>
      </View>

      {/* Selector de grupos */}
      <View style={styles.selectorWrap}>
        {spacesLoading && spaces.length === 0 ? (
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
            <Skeleton width={116} height={38} borderRadius={999} />
            <Skeleton width={104} height={38} borderRadius={999} />
          </View>
        ) : spaces.length > 0 ? (
          <SpaceSelector
            spaces={spaces}
            activeSpaceId={activeSpaceId}
            onSelect={(id) => {
              setActiveSpaceId(id);
            }}
          />
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {spacesLoading && spaces.length === 0 && (
          <View style={styles.card}>
            <Skeleton width="55%" height={24} />
            <Skeleton width="35%" height={14} />
            <Skeleton width="100%" height={48} borderRadius={16} />
          </View>
        )}

        {/* Estado vacío limpio si aún no tiene grupos */}
        {!spacesLoading && spaces.length === 0 && (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="people" size={30} color={theme.colors.accent} />
            </View>
            <Text style={styles.emptyTitle}>Crea tu primer espacio</Text>
            <Text style={styles.emptySub}>
              Invita a tu pareja, mejores amigos o familia (de 2 a 4 personas).
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => openAddSheet('create')}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>Crear grupo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.ghostBtn}
              onPress={() => openAddSheet('join')}
              activeOpacity={0.8}
            >
              <Text style={styles.ghostBtnText}>Ya tengo un código</Text>
            </TouchableOpacity>
          </View>
        )}

        {activeSpace && (
          <>
            {/* BLOQUE 1: Grupo activo + Toque rápido */}
            <View style={styles.card}>
              <View style={styles.spaceTop}>
                <TouchableOpacity
                  style={[styles.spaceAvatar, { backgroundColor: activeColorHex }]}
                  onPress={() => setSheet('edit_style')}
                  activeOpacity={0.85}
                >
                  <Ionicons name={activeIconName} size={23} color={theme.colors.onPhoto} />
                </TouchableOpacity>

                <View style={styles.flex}>
                  <Text style={styles.spaceName} numberOfLines={1}>
                    {activeSpace.name}
                  </Text>
                  <Text style={styles.spaceSub}>
                    {totalMembers} de {activeSpace.max_members} personas
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.codePill}
                  onPress={() => handleCopyCode(activeSpace.invite_code)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.codeText, { color: activeColorHex }]}>
                    {activeSpace.invite_code}
                  </Text>
                  <Ionicons name="copy-outline" size={14} color={activeColorHex} />
                </TouchableOpacity>
              </View>

              {/* Miembros con foto de perfil + nombre debajo */}
              <View style={styles.membersAvatarsRow}>
                {activeSpace.members.map((m) => {
                  const memberName = m.profile?.display_name ?? 'Miembro';
                  const memberAvatar = m.profile?.avatar_url;
                  return (
                    <View key={m.user_id} style={styles.memberAvatarCol}>
                      {memberAvatar ? (
                        <Image source={{ uri: memberAvatar }} style={styles.memberPhoto} />
                      ) : (
                        <View
                          style={[
                            styles.memberPhotoFallback,
                            { backgroundColor: theme.colors.surfaceAlt },
                          ]}
                        >
                          <Text style={[styles.memberInitial, { color: activeColorHex }]}>
                            {memberName[0]?.toUpperCase() ?? 'M'}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.memberNameBelow} numberOfLines={1}>
                        {memberName}
                      </Text>
                    </View>
                  );
                })}

                <TouchableOpacity
                  style={styles.memberAvatarCol}
                  onPress={() => setSheet('edit_style')}
                  activeOpacity={0.8}
                >
                  <View style={styles.memberPhotoFallback}>
                    <Ionicons name="color-palette-outline" size={18} color={theme.colors.textMuted} />
                  </View>
                  <Text style={styles.memberNameBelow} numberOfLines={1}>
                    Estilo
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              {/* Toque rápido o mensaje personalizado */}
              <View style={styles.nudgeChips}>
                {QUICK_NUDGES.map((msg) => {
                  const selected = nudgeMessage === msg;
                  return (
                    <TouchableOpacity
                      key={msg}
                      style={[
                        styles.nudgeChip,
                        selected && { backgroundColor: theme.colors.accentSoft },
                      ]}
                      onPress={() => setNudgeMessage(msg)}
                    >
                      <Text
                        style={[
                          styles.nudgeChipText,
                          selected && { color: theme.colors.accent, fontFamily: theme.fonts.bold },
                        ]}
                      >
                        {msg}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TextInput
                style={styles.input}
                placeholder="O escribe tu propio mensaje de toque..."
                placeholderTextColor={theme.colors.textMuted}
                value={nudgeMessage}
                onChangeText={setNudgeMessage}
                maxLength={100}
              />

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: activeColorHex }, busy && { opacity: 0.65 }]}
                onPress={handleSendNudge}
                disabled={busy}
                activeOpacity={0.85}
              >
                {busy ? (
                  <ActivityIndicator color={theme.colors.onPhoto} />
                ) : (
                  <View style={styles.btnInnerRow}>
                    <Ionicons name="notifications-outline" size={18} color={theme.colors.onPhoto} />
                    <Text style={styles.primaryBtnText}>Dar un toque</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* BLOQUE 2: Reto de la semana (separado y limpio) */}
            <View style={styles.card}>
              {activeChallenge ? (
                <>
                  <View style={styles.challengeTop}>
                    <View style={[styles.challengeIconBadge, { backgroundColor: activeColorHex }]}>
                      <Ionicons
                        name={getChallengeIconName(activeChallenge.challenge.emoji)}
                        size={20}
                        color={theme.colors.onPhoto}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.challengeKicker}>
                        {formatChallengeDurationLabel(
                          activeChallenge.duration_type,
                          activeChallenge.ends_at
                        )}
                        {activeChallenge.createdByName
                          ? ` · ${activeChallenge.createdByName.toUpperCase()}`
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

                  <View style={styles.rowBtns}>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, styles.flex]}
                      onPress={() => router.push('/(tabs)')}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="camera-outline" size={18} color={theme.colors.text} />
                      <Text style={styles.secondaryBtnText}>Hacer con cámara</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconSquareBtn}
                      onPress={openChallengeSheet}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="create-outline" size={19} color={theme.colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <TouchableOpacity
                  style={styles.emptyChallengeBtn}
                  onPress={openChallengeSheet}
                  activeOpacity={0.8}
                >
                  <View style={styles.emptyChallengeIcon}>
                    <Ionicons name="sparkles-outline" size={20} color={theme.colors.highlight} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.cardTitle}>Sin reto activo</Text>
                    <Text style={styles.spaceSub}>Propón un reto semanal, mensual o indefinido</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* HOJA 1: Crear grupo o Unirse con código */}
      <Modal
        visible={sheet === 'add_space'}
        transparent
        animationType="fade"
        onRequestClose={() => setSheet(null)}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={styles.sheetBackdrop} onPress={() => setSheet(null)}>
            <Pressable style={styles.sheetCard} onPress={() => {}}>
              <View style={styles.sheetHandle} />
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 14 }}
              >

            <View style={styles.sheetTabs}>
              <TouchableOpacity
                style={[styles.sheetTab, addTab === 'create' && styles.sheetTabActive]}
                onPress={() => setAddTab('create')}
              >
                <Text style={[styles.sheetTabText, addTab === 'create' && styles.sheetTabTextActive]}>
                  Crear grupo
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sheetTab, addTab === 'join' && styles.sheetTabActive]}
                onPress={() => setAddTab('join')}
              >
                <Text style={[styles.sheetTabText, addTab === 'join' && styles.sheetTabTextActive]}>
                  Unirme con código
                </Text>
              </TouchableOpacity>
            </View>

            {addTab === 'create' ? (
              <View style={styles.sheetBody}>
                <TextInput
                  style={styles.input}
                  placeholder="Nombre del grupo (ej. Nosotros)"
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
                        onPress={() => setNewColor(c.key)}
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
                        onPress={() => setNewIcon(ic)}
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
                  <Text style={styles.limitLabel}>Máximo de personas</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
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
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: getSpaceColorHex(newColor) }]}
                  onPress={handleCreateSpace}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color={theme.colors.onPhoto} />
                  ) : (
                    <Text style={styles.primaryBtnText}>Crear espacio</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.sheetBody}>
                <Text style={styles.spaceSub}>
                  Escribe el código de 6 letras que te compartió tu grupo.
                </Text>
                <TextInput
                  style={[styles.input, styles.codeInput]}
                  placeholder="K7P9QA"
                  placeholderTextColor={theme.colors.textMuted}
                  value={inviteCode}
                  onChangeText={setInviteCode}
                  maxLength={6}
                  autoCapitalize="characters"
                  autoFocus
                />
                <TouchableOpacity style={styles.primaryBtn} onPress={handleJoinSpace} disabled={busy}>
                  {busy ? (
                    <ActivityIndicator color={theme.colors.onPhoto} />
                  ) : (
                    <Text style={styles.primaryBtnText}>Unirme al grupo</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* HOJA 2: Personalizar color e ícono del grupo activo */}
      <Modal
        visible={sheet === 'edit_style'}
        transparent
        animationType="fade"
        onRequestClose={() => setSheet(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setSheet(null)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Estilo de {activeSpace?.name}</Text>

            <Text style={styles.sectionMini}>Color</Text>
            <View style={styles.colorRow}>
              {SPACE_COLOR_OPTIONS.map((c) => {
                const selected = activeSpace?.color === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    style={[
                      styles.colorDot,
                      { backgroundColor: c.hex },
                      selected && styles.colorDotSelected,
                    ]}
                    onPress={() =>
                      activeSpace && handlePickExistingAppearance(c.key, activeSpace.icon)
                    }
                  >
                    {selected && (
                      <Ionicons name="checkmark" size={16} color={theme.colors.onPhoto} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionMini}>Ícono blanco</Text>
            <View style={styles.iconRow}>
              {SPACE_ICON_OPTIONS.map((ic) => {
                const selected = activeSpace?.icon === ic;
                return (
                  <TouchableOpacity
                    key={ic}
                    style={[
                      styles.iconChoice,
                      selected && { backgroundColor: activeColorHex },
                    ]}
                    onPress={() =>
                      activeSpace && handlePickExistingAppearance(activeSpace.color, ic)
                    }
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

            <TouchableOpacity style={styles.secondaryBtn} onPress={() => setSheet(null)}>
              <Text style={styles.secondaryBtnText}>Listo</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* HOJA 3: Crear o cambiar el reto semanal */}
      <Modal
        visible={sheet === 'edit_challenge'}
        transparent
        animationType="fade"
        onRequestClose={() => setSheet(null)}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={styles.sheetBackdrop} onPress={() => setSheet(null)}>
            <Pressable style={styles.sheetCard} onPress={() => {}}>
              <View style={styles.sheetHandle} />
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 14 }}
              >
            <Text style={styles.sheetTitle}>
              {activeChallenge ? 'Cambiar reto' : 'Proponer reto'}
            </Text>

            <Text style={styles.sectionMini}>Duración</Text>
            <View style={styles.sheetTabs}>
              {DURATION_OPTIONS.map((opt) => {
                const selected = challengeDuration === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.sheetTab, selected && styles.sheetTabActive]}
                    onPress={() => setChallengeDuration(opt.key)}
                  >
                    <Text style={[styles.sheetTabText, selected && styles.sheetTabTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.durationDateHint}>{getDurationPreview(challengeDuration)}</Text>

            <Text style={styles.sectionMini}>Ícono</Text>
            <View style={styles.iconRow}>
              {CHALLENGE_ICON_OPTIONS.map((ic) => {
                const selected = challengeIcon === ic;
                return (
                  <TouchableOpacity
                    key={ic}
                    style={[
                      styles.iconChoice,
                      selected && { backgroundColor: activeColorHex },
                    ]}
                    onPress={() => setChallengeIcon(ic)}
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
              style={[styles.primaryBtn, { backgroundColor: activeColorHex }]}
              onPress={handleSaveChallenge}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color={theme.colors.onPhoto} />
              ) : (
                <Text style={styles.primaryBtnText}>Publicar reto</Text>
              )}
            </TouchableOpacity>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    safe: { flex: 1, backgroundColor: theme.colors.bg },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 10,
    },
    title: { color: theme.colors.text, fontSize: 28, fontFamily: theme.fonts.extrabold },
    addBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.accent,
      justifyContent: 'center',
      alignItems: 'center',
    },
    selectorWrap: { marginBottom: 10 },
    scroll: { paddingHorizontal: 16, gap: 14, paddingBottom: 28 },

    // Tarjeta limpia sin bordes duros
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 18,
      gap: 14,
    },
    cardTitle: { color: theme.colors.text, fontSize: 16, fontFamily: theme.fonts.bold },

    // Bloque 1: Espacio + Toque
    spaceTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    spaceAvatar: {
      width: 46,
      height: 46,
      borderRadius: 23,
      justifyContent: 'center',
      alignItems: 'center',
    },
    spaceName: { color: theme.colors.text, fontSize: 20, fontFamily: theme.fonts.extrabold },
    spaceSub: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.regular },
    codePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
    },
    codeText: { fontFamily: theme.fonts.extrabold, fontSize: 13, letterSpacing: 1 },
    membersAvatarsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 14,
      paddingVertical: 2,
    },
    memberAvatarCol: {
      alignItems: 'center',
      width: 58,
      gap: 5,
    },
    memberPhoto: {
      width: 48,
      height: 48,
      borderRadius: 24,
    },
    memberPhotoFallback: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    memberInitial: {
      fontSize: 18,
      fontFamily: theme.fonts.extrabold,
    },
    memberNameBelow: {
      color: theme.colors.text,
      fontSize: 11,
      fontFamily: theme.fonts.semibold,
      textAlign: 'center',
      width: '100%',
    },
    divider: {
      height: 1,
      backgroundColor: theme.colors.border,
      opacity: 0.6,
    },
    nudgeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    nudgeChip: {
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
    },
    nudgeChipText: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.medium },

    // Bloque 2: Reto
    challengeTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    challengeIconBadge: {
      width: 42,
      height: 42,
      borderRadius: 21,
      justifyContent: 'center',
      alignItems: 'center',
    },
    durationDateHint: {
      color: theme.colors.accent,
      fontSize: 12,
      fontFamily: theme.fonts.semibold,
      marginTop: -6,
    },
    challengeKicker: { color: theme.colors.highlight, fontSize: 11, fontFamily: theme.fonts.extrabold },
    challengeTitle: { color: theme.colors.text, fontSize: 17, fontFamily: theme.fonts.bold },
    challengeDesc: {
      color: theme.colors.textMuted,
      fontSize: 14,
      fontFamily: theme.fonts.regular,
      lineHeight: 20,
    },
    progressBadge: {
      backgroundColor: theme.colors.secondarySoft,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: theme.radius.full,
    },
    progressBadgeText: { color: theme.colors.secondary, fontFamily: theme.fonts.extrabold, fontSize: 13 },
    rowBtns: { flexDirection: 'row', gap: 10, alignItems: 'center' },
    iconSquareBtn: {
      width: 50,
      height: 50,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyChallengeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    emptyChallengeIcon: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.colors.highlightSoft,
      justifyContent: 'center',
      alignItems: 'center',
    },

    // Estado vacío inicial
    emptyCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 28,
      alignItems: 'center',
      gap: 12,
      marginTop: 12,
    },
    emptyIconWrap: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: theme.colors.accentSoft,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyTitle: { color: theme.colors.text, fontSize: 20, fontFamily: theme.fonts.extrabold },
    emptySub: {
      color: theme.colors.textMuted,
      fontSize: 14,
      fontFamily: theme.fonts.regular,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: 4,
    },

    // Botones
    btnInnerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primaryBtn: {
      backgroundColor: theme.colors.accent,
      borderRadius: theme.radius.md,
      height: 50,
      paddingHorizontal: 20,
      justifyContent: 'center',
      alignItems: 'center',
      width: '100%',
    },
    primaryBtnText: { color: theme.colors.onPhoto, fontFamily: theme.fonts.bold, fontSize: 15 },
    secondaryBtn: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      height: 50,
      paddingHorizontal: 16,
    },
    secondaryBtnText: { color: theme.colors.text, fontFamily: theme.fonts.bold, fontSize: 14 },
    ghostBtn: { paddingVertical: 8 },
    ghostBtnText: { color: theme.colors.accent, fontFamily: theme.fonts.bold, fontSize: 14 },

    // Hojas inferiores (Modales limpios)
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
      maxHeight: '86%',
      gap: 14,
    },
    sheetHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.border,
      alignSelf: 'center',
    },
    sheetTitle: { color: theme.colors.text, fontSize: 19, fontFamily: theme.fonts.bold },
    sheetTabs: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      padding: 4,
      gap: 4,
    },
    sheetTab: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: theme.radius.sm,
      alignItems: 'center',
    },
    sheetTabActive: {
      backgroundColor: theme.colors.surface,
    },
    sheetTabText: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.semibold },
    sheetTabTextActive: { color: theme.colors.text, fontFamily: theme.fonts.bold },
    sheetBody: { gap: 12 },
    sectionMini: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.bold },
    input: {
      backgroundColor: theme.colors.surfaceAlt,
      color: theme.colors.text,
      borderRadius: theme.radius.md,
      paddingHorizontal: 15,
      paddingVertical: 13,
      fontSize: 15,
      fontFamily: theme.fonts.regular,
    },
    codeInput: {
      textTransform: 'uppercase',
      textAlign: 'center',
      fontSize: 20,
      fontFamily: theme.fonts.extrabold,
      letterSpacing: 6,
    },
    colorRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    colorDot: {
      width: 34,
      height: 34,
      borderRadius: 17,
      justifyContent: 'center',
      alignItems: 'center',
    },
    colorDotSelected: { transform: [{ scale: 1.1 }] },
    iconRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    iconChoice: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    limitRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 2,
    },
    limitLabel: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.medium },
    numBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    numBtnActive: { backgroundColor: theme.colors.accent },
    numBtnText: { color: theme.colors.text, fontFamily: theme.fonts.bold },
    numBtnTextActive: { color: theme.colors.onAccent },
  });
