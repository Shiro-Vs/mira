import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { SpaceSelector } from '../../src/components/SpaceSelector';
import { Skeleton } from '../../src/components/Skeleton';
import { useMira } from '../../src/context/MiraContext';
import { useTheme } from '../../src/context/ThemeContext';
import { getSpaceColorHex, type MiraTheme } from '../../src/constants/theme';
import { supabase } from '../../src/lib/supabase';
import type { Moment, Profile } from '../../src/types/mira';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatReadableDay(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  if (!y || !m || !d) return dayKey;
  return `${d} de ${MONTHS[m - 1]}`;
}

function VoicePlayerButton({
  uri,
  styles,
  iconColor,
}: {
  uri: string;
  styles: ReturnType<typeof createStyles>;
  iconColor: string;
}) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const playing = Boolean(status.playing);

  const toggle = () => {
    if (playing) {
      player.pause();
    } else {
      player.seekTo(0);
      player.play();
    }
  };

  return (
    <TouchableOpacity style={styles.audioBtn} onPress={toggle} activeOpacity={0.8}>
      <Ionicons name={playing ? 'pause' : 'play'} size={15} color={iconColor} />
      <Text style={styles.audioBtnText}>{playing ? 'Pausar nota de voz' : 'Escuchar nota de voz'}</Text>
    </TouchableOpacity>
  );
}

export default function CalendarScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { spaces, activeSpace, activeSpaceId, momentsVersion, setActiveSpaceId } = useMira();
  const activeSpaceColor = getSpaceColorHex(activeSpace?.color);
  const todayKey = useMemo(() => getTodayKey(), []);

  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [moments, setMoments] = useState<Moment[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [fullscreenMoment, setFullscreenMoment] = useState<Moment | null>(null);
  const [zoomLevel, setZoomLevel] = useState<1 | 2 | 3>(1);
  const lastTapRef = useRef(0);
  const screenWidth = Dimensions.get('window').width;
  const screenHeight = Dimensions.get('window').height;

  const closeLightbox = () => {
    setFullscreenMoment(null);
    setZoomLevel(1);
  };

  const handleToggleZoom = () => {
    setZoomLevel((z) => (z === 1 ? 2 : z === 2 ? 3 : 1));
  };

  const handlePhotoTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      handleToggleZoom();
    }
    lastTapRef.current = now;
  };

  const monthCacheRef = useRef<Record<string, Moment[]>>({});

  const fetchMonthMoments = useCallback(
    async (force = false) => {
      if (!activeSpaceId) {
        setMoments([]);
        return;
      }

      const cacheKey = `${activeSpaceId}:${cursor.year}-${cursor.month}`;
      if (!force && monthCacheRef.current[cacheKey]) {
        setMoments(monthCacheRef.current[cacheKey]);
        return;
      }

      if (force) setRefreshing(true);
      else setLoading(true);

      try {
        const start = new Date(cursor.year, cursor.month, 1).toISOString();
        const end = new Date(cursor.year, cursor.month + 1, 1).toISOString();

        const { data, error } = await supabase
          .from('moments')
          .select(
            `
            id, space_id, author_id, space_challenge_id, image_url, audio_url, note,
            ai_status, ai_description, ai_transcript, ai_tags, created_at,
            author:profiles ( id, display_name, avatar_url, expo_push_token )
          `
          )
          .eq('space_id', activeSpaceId)
          .gte('created_at', start)
          .lt('created_at', end)
          .order('created_at', { ascending: false });

        if (error) throw error;

        const normalized: Moment[] = (data ?? []).map((row) => ({
          ...row,
          author: Array.isArray(row.author) ? row.author[0] : (row.author as Profile | undefined),
        }));

        monthCacheRef.current[cacheKey] = normalized;
        setMoments(normalized);
      } catch (err) {
        console.warn('[calendar] Error cargando momentos:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeSpaceId, cursor.year, cursor.month]
  );

  useEffect(() => {
    fetchMonthMoments();
  }, [fetchMonthMoments]);

  // Refresca el mes automáticamente cuando envías un Mira nuevo desde Cámara
  useEffect(() => {
    if (momentsVersion > 0) {
      monthCacheRef.current = {};
      fetchMonthMoments(true);
    }
  }, [momentsVersion, fetchMonthMoments]);

  const filteredMoments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return moments;
    return moments.filter((m) => {
      const hay = [
        m.note ?? '',
        m.ai_description ?? '',
        m.ai_transcript ?? '',
        ...(m.ai_tags ?? []),
        m.author?.display_name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [moments, searchQuery]);

  const momentsByDay = useMemo(() => {
    const map: Record<string, Moment[]> = {};
    for (const m of filteredMoments) {
      const d = new Date(m.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      if (!map[key]) map[key] = [];
      map[key].push(m);
    }
    return map;
  }, [filteredMoments]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(cursor.year, cursor.month, 1);
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ day: number | null; key: string }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, key: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      cells.push({ day: d, key });
    }
    return cells;
  }, [cursor]);

  const isSearching = searchQuery.trim().length > 0;
  const visibleMoments = isSearching ? filteredMoments : momentsByDay[selectedDayKey] ?? [];

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Visor a pantalla completa con zoom real (doble toque o botón 1x/2x/3x) */}
      <Modal
        visible={Boolean(fullscreenMoment)}
        transparent={false}
        animationType="fade"
        onRequestClose={closeLightbox}
      >
        <View style={styles.lightboxBackdrop}>
          <SafeAreaView style={styles.lightboxSafe}>
            <View style={styles.lightboxTop}>
              <View style={styles.authorRow}>
                {fullscreenMoment?.author?.avatar_url ? (
                  <Image
                    source={{ uri: fullscreenMoment.author.avatar_url }}
                    style={styles.miniAvatarImg}
                  />
                ) : (
                  <View style={styles.miniAvatar}>
                    <Text style={styles.miniAvatarText}>
                      {(fullscreenMoment?.author?.display_name?.[0] ?? 'M').toUpperCase()}
                    </Text>
                  </View>
                )}
                <View>
                  <Text style={styles.lightboxAuthor}>
                    {fullscreenMoment?.author?.display_name ?? 'Miembro'}
                  </Text>
                  {fullscreenMoment && (
                    <Text style={styles.lightboxDate}>
                      {new Date(fullscreenMoment.created_at).toLocaleString([], {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.lightboxActions}>
                <TouchableOpacity style={styles.lightboxZoomBtn} onPress={handleToggleZoom}>
                  <Ionicons name="search-outline" size={14} color={theme.colors.onPhoto} />
                  <Text style={styles.lightboxZoomText}>{zoomLevel}x</Text>
                </TouchableOpacity>
                <Pressable style={styles.lightboxClose} onPress={closeLightbox}>
                  <Ionicons name="close" size={22} color={theme.colors.onPhoto} />
                </Pressable>
              </View>
            </View>

            {fullscreenMoment && (
              <ScrollView
                style={styles.lightboxScroll}
                contentContainerStyle={styles.lightboxScrollContent}
                maximumZoomScale={3}
                minimumZoomScale={1}
                bouncesZoom
                horizontal={zoomLevel > 1}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
                centerContent
              >
                <ScrollView
                  nestedScrollEnabled
                  contentContainerStyle={styles.lightboxScrollContent}
                  showsVerticalScrollIndicator={false}
                >
                  <Pressable onPress={handlePhotoTap}>
                    <Image
                      source={{ uri: fullscreenMoment.image_url }}
                      style={{
                        width: (screenWidth - 24) * zoomLevel,
                        height: screenHeight * 0.68 * zoomLevel,
                        borderRadius: zoomLevel === 1 ? 20 : 0,
                      }}
                      resizeMode="contain"
                    />
                  </Pressable>
                </ScrollView>
              </ScrollView>
            )}

            <View style={styles.lightboxFooter}>
              {fullscreenMoment?.note ? (
                <Text style={styles.lightboxNote}>{fullscreenMoment.note}</Text>
              ) : (
                <Text style={styles.lightboxHint}>Doble toque en la foto para acercar</Text>
              )}
            </View>
          </SafeAreaView>
        </View>
      </Modal>

      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Calendario</Text>
          <Text style={styles.subtitle}>
            {moments.length === 1 ? '1 recuerdo este mes' : `${moments.length} recuerdos este mes`}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.iconBtn, showSearch && styles.iconBtnActive]}
          onPress={() => {
            setShowSearch((v) => {
              if (v) setSearchQuery('');
              return !v;
            });
          }}
        >
          <Ionicons
            name={showSearch ? 'close' : 'search-outline'}
            size={20}
            color={showSearch ? theme.colors.accent : theme.colors.text}
          />
        </TouchableOpacity>
      </View>

      {showSearch && (
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={17} color={theme.colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar por nota, voz o etiqueta IA..."
            placeholderTextColor={theme.colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      <View style={styles.selectorWrap}>
        <SpaceSelector spaces={spaces} activeSpaceId={activeSpaceId} onSelect={setActiveSpaceId} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchMonthMoments(true)}
            tintColor={theme.colors.accent}
          />
        }
      >
        <View style={styles.monthBar}>
          <TouchableOpacity style={styles.navBtn} onPress={() => shiftMonth(-1)}>
            <Ionicons name="chevron-back" size={19} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={styles.monthLabel}>
            {MONTHS[cursor.month]} {cursor.year}
          </Text>
          <TouchableOpacity style={styles.navBtn} onPress={() => shiftMonth(1)}>
            <Ionicons name="chevron-forward" size={19} color={theme.colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.weekRow}>
          {WEEKDAYS.map((w) => (
            <Text key={w} style={styles.weekday}>
              {w}
            </Text>
          ))}
        </View>

        {loading ? (
          <View style={styles.grid}>
            {Array.from({ length: 35 }).map((_, i) => (
              <View key={`sk-${i}`} style={styles.dayCell}>
                <Skeleton width="100%" height={44} borderRadius={12} />
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.grid}>
            {calendarCells.map((cell) => {
              if (!cell.day) {
                return <View key={cell.key} style={styles.dayCell} />;
              }
              const list = momentsByDay[cell.key] ?? [];
              const cover = list[0];
              const isSelected = !isSearching && selectedDayKey === cell.key;
              const isToday = cell.key === todayKey;

              return (
                <TouchableOpacity
                  key={cell.key}
                  style={[
                    styles.dayCell,
                    isToday && !cover && styles.dayCellToday,
                    isSelected && { borderColor: activeSpaceColor },
                  ]}
                  onPress={() => {
                    setSearchQuery('');
                    setSelectedDayKey(cell.key);
                  }}
                  activeOpacity={0.8}
                >
                  {cover ? (
                    <>
                      <Image source={{ uri: cover.image_url }} style={styles.dayThumb} />
                      <View style={styles.dayOverlay}>
                        <View style={styles.dayTopRow}>
                          <Text style={styles.dayNumLight}>{cell.day}</Text>
                          <View
                            style={[styles.groupDot, { backgroundColor: activeSpaceColor }]}
                          />
                        </View>
                        {list.length > 1 && (
                          <View
                            style={[styles.countBadge, { backgroundColor: activeSpaceColor }]}
                          >
                            <Text style={styles.countBadgeText}>{list.length}</Text>
                          </View>
                        )}
                      </View>
                    </>
                  ) : (
                    <Text style={[styles.dayNum, isToday && styles.dayNumToday]}>{cell.day}</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Detalle del día o resultados de búsqueda */}
        <View style={styles.detailSection}>
          <Text style={styles.detailTitle}>
            {isSearching
              ? `Resultados para "${searchQuery.trim()}"`
              : selectedDayKey === todayKey
                ? 'Hoy'
                : formatReadableDay(selectedDayKey)}
          </Text>

          {visibleMoments.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="images-outline" size={26} color={theme.colors.textMuted} />
              <Text style={styles.emptyDay}>
                {isSearching
                  ? 'No encontramos recuerdos con esa búsqueda.'
                  : 'Sin recuerdos este día todavía.'}
              </Text>
            </View>
          ) : (
            visibleMoments.map((m) => {
              const authorName = m.author?.display_name ?? 'Miembro';
              return (
                <View key={m.id} style={styles.momentCard}>
                  <View style={styles.momentHeader}>
                    <View style={styles.authorRow}>
                      {m.author?.avatar_url ? (
                        <Image source={{ uri: m.author.avatar_url }} style={styles.miniAvatarImg} />
                      ) : (
                        <View style={styles.miniAvatar}>
                          <Text style={styles.miniAvatarText}>
                            {authorName[0]?.toUpperCase() ?? 'M'}
                          </Text>
                        </View>
                      )}
                      <View>
                        <Text style={styles.authorName}>{authorName}</Text>
                        <Text style={styles.momentTime}>
                          {new Date(m.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                      </View>
                    </View>

                    {m.space_challenge_id && (
                      <View style={styles.challengeTag}>
                        <Ionicons name="sparkles" size={12} color={theme.colors.highlight} />
                        <Text style={styles.challengeTagText}>Reto</Text>
                      </View>
                    )}
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.92}
                    onPress={() => setFullscreenMoment(m)}
                  >
                    <Image source={{ uri: m.image_url }} style={styles.momentPhoto} />
                  </TouchableOpacity>

                  {m.note ? <Text style={styles.momentNote}>{m.note}</Text> : null}

                  {m.audio_url ? (
                    <VoicePlayerButton
                      uri={m.audio_url}
                      styles={styles}
                      iconColor={theme.colors.accent}
                    />
                  ) : null}

                  {m.ai_status === 'done' && (m.ai_description || m.ai_transcript) ? (
                    <View style={styles.aiBox}>
                      <View style={styles.aiLabelRow}>
                        <Ionicons name="sparkles" size={13} color={theme.colors.secondary} />
                        <Text style={styles.aiLabel}>Gemini</Text>
                      </View>
                      {m.ai_description ? (
                        <Text style={styles.aiText}>{m.ai_description}</Text>
                      ) : null}
                      {m.ai_transcript ? (
                        <Text style={styles.aiTranscript}>“{m.ai_transcript}”</Text>
                      ) : null}
                      {m.ai_tags && m.ai_tags.length > 0 ? (
                        <View style={styles.tagRow}>
                          {m.ai_tags.map((tag) => (
                            <View key={tag} style={styles.tag}>
                              <Text style={styles.tagText}>#{tag}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ) : m.ai_status === 'pending' || m.ai_status === 'processing' ? (
                    <View style={styles.aiLabelRow}>
                      <Ionicons name="sparkles-outline" size={13} color={theme.colors.textMuted} />
                      <Text style={styles.aiPending}>Analizando recuerdo en el próximo lote...</Text>
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: MiraTheme) =>
  StyleSheet.create({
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
    subtitle: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.regular },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    iconBtnActive: {
      backgroundColor: theme.colors.accentSoft,
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginHorizontal: 16,
      marginBottom: 10,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      paddingHorizontal: 14,
      height: 46,
    },
    searchInput: {
      flex: 1,
      color: theme.colors.text,
      fontSize: 14,
      fontFamily: theme.fonts.regular,
    },
    selectorWrap: { marginBottom: 8 },
    scrollContent: { paddingHorizontal: 16, paddingBottom: 28 },
    monthBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginVertical: 10,
    },
    navBtn: {
      width: 36,
      height: 36,
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
    },
    monthLabel: { color: theme.colors.text, fontSize: 17, fontFamily: theme.fonts.bold },
    weekRow: { flexDirection: 'row', marginBottom: 6 },
    weekday: {
      flex: 1,
      textAlign: 'center',
      color: theme.colors.textMuted,
      fontSize: 12,
      fontFamily: theme.fonts.bold,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    dayCell: {
      width: '14.285%',
      aspectRatio: 0.88,
      padding: 3,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 14,
      borderWidth: 2,
      borderColor: theme.colors.bg,
    },
    dayCellToday: {
      backgroundColor: theme.colors.accentSoft,
    },
    dayCellSelected: {
      borderColor: theme.colors.accent,
    },
    dayThumb: {
      width: '100%',
      height: '100%',
      borderRadius: 11,
    },
    dayOverlay: {
      position: 'absolute',
      top: 3,
      left: 3,
      right: 3,
      bottom: 3,
      borderRadius: 11,
      backgroundColor: theme.colors.overlaySoft,
      justifyContent: 'space-between',
      padding: 4,
    },
    dayTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    groupDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: theme.colors.onPhoto,
    },
    dayNum: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.semibold },
    dayNumToday: { color: theme.colors.accent, fontFamily: theme.fonts.extrabold },
    dayNumLight: { color: theme.colors.onPhoto, fontSize: 12, fontFamily: theme.fonts.extrabold },
    countBadge: {
      alignSelf: 'flex-end',
      backgroundColor: theme.colors.accent,
      borderRadius: 99,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    countBadgeText: { color: theme.colors.onAccent, fontSize: 10, fontFamily: theme.fonts.extrabold },

    // Detalle del día
    detailSection: { marginTop: 22, gap: 12 },
    detailTitle: { color: theme.colors.text, fontSize: 19, fontFamily: theme.fonts.bold },
    emptyCard: {
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.lg,
      padding: 24,
      alignItems: 'center',
      gap: 8,
    },
    emptyDay: {
      color: theme.colors.textMuted,
      fontSize: 14,
      fontFamily: theme.fonts.regular,
      textAlign: 'center',
    },
    momentCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 14,
      gap: 12,
    },
    momentHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    authorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    miniAvatarImg: {
      width: 34,
      height: 34,
      borderRadius: 17,
    },
    miniAvatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.colors.accentSoft,
      justifyContent: 'center',
      alignItems: 'center',
    },
    miniAvatarText: {
      color: theme.colors.accent,
      fontSize: 14,
      fontFamily: theme.fonts.extrabold,
    },
    authorName: { color: theme.colors.text, fontFamily: theme.fonts.bold, fontSize: 15 },
    momentTime: { color: theme.colors.textMuted, fontFamily: theme.fonts.regular, fontSize: 12 },
    challengeTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.colors.highlightSoft,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: theme.radius.full,
    },
    challengeTagText: {
      color: theme.colors.highlight,
      fontSize: 11,
      fontFamily: theme.fonts.bold,
    },
    momentPhoto: { width: '100%', aspectRatio: 4 / 5, borderRadius: 20 },
    momentNote: { color: theme.colors.text, fontFamily: theme.fonts.regular, fontSize: 15, lineHeight: 22 },
    audioBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 8,
      backgroundColor: theme.colors.accentSoft,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: theme.radius.full,
    },
    audioBtnText: { color: theme.colors.accent, fontSize: 13, fontFamily: theme.fonts.bold },
    aiBox: {
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      padding: 12,
      gap: 6,
    },
    aiLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    aiLabel: { color: theme.colors.secondary, fontSize: 12, fontFamily: theme.fonts.bold },
    aiText: { color: theme.colors.text, fontSize: 13, fontFamily: theme.fonts.regular, lineHeight: 19 },
    aiTranscript: {
      color: theme.colors.textMuted,
      fontSize: 13,
      fontFamily: theme.fonts.regular,
      fontStyle: 'italic',
    },
    tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
    tag: {
      backgroundColor: theme.colors.secondarySoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: theme.radius.full,
    },
    tagText: { color: theme.colors.secondary, fontSize: 11, fontFamily: theme.fonts.semibold },
    aiPending: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.regular },

    // Visor a pantalla completa (fondo sólido oscuro + zoom)
    lightboxBackdrop: {
      flex: 1,
      backgroundColor: theme.colors.lightboxBg,
    },
    lightboxSafe: {
      flex: 1,
      justifyContent: 'space-between',
    },
    lightboxTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    lightboxActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    lightboxZoomBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 38,
      paddingHorizontal: 12,
      borderRadius: 19,
      backgroundColor: theme.colors.overlayMedium,
    },
    lightboxZoomText: {
      color: theme.colors.onPhoto,
      fontSize: 13,
      fontFamily: theme.fonts.bold,
    },
    lightboxAuthor: {
      color: theme.colors.onPhoto,
      fontSize: 16,
      fontFamily: theme.fonts.bold,
    },
    lightboxDate: {
      color: theme.colors.onPhotoMuted,
      fontSize: 12,
      fontFamily: theme.fonts.regular,
    },
    lightboxClose: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.colors.overlayMedium,
      justifyContent: 'center',
      alignItems: 'center',
    },
    lightboxScroll: {
      flex: 1,
    },
    lightboxScrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 12,
    },
    lightboxFooter: {
      paddingHorizontal: 20,
      paddingVertical: 14,
      alignItems: 'center',
    },
    lightboxNote: {
      color: theme.colors.onPhoto,
      fontSize: 15,
      fontFamily: theme.fonts.medium,
      textAlign: 'center',
      lineHeight: 22,
    },
    lightboxHint: {
      color: theme.colors.onPhotoMuted,
      fontSize: 12,
      fontFamily: theme.fonts.regular,
    },
  });
