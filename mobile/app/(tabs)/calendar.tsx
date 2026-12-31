import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAudioPlayer } from 'expo-audio';
import { SpaceSelector } from '../../src/components/SpaceSelector';
import { Skeleton } from '../../src/components/Skeleton';
import { useMira } from '../../src/context/MiraContext';
import { useTheme } from '../../src/context/ThemeContext';
import type { MiraTheme } from '../../src/constants/theme';
import { supabase } from '../../src/lib/supabase';
import type { Moment, Profile } from '../../src/types/mira';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function VoicePlayerButton({ uri, styles, iconColor }: { uri: string; styles: ReturnType<typeof createStyles>; iconColor: string }) {
  const player = useAudioPlayer(uri);
  const [playing, setPlaying] = useState(false);

  const toggle = () => {
    if (playing) {
      player.pause();
      setPlaying(false);
    } else {
      player.seekTo(0);
      player.play();
      setPlaying(true);
    }
  };

  return (
    <TouchableOpacity style={styles.audioBtn} onPress={toggle}>
      <Ionicons name={playing ? 'pause' : 'play'} size={15} color={iconColor} />
      <Text style={styles.audioBtnText}>{playing ? 'Pausar voz' : 'Escuchar nota de voz'}</Text>
    </TouchableOpacity>
  );
}

export default function CalendarScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { spaces, activeSpaceId, setActiveSpaceId } = useMira();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [moments, setMoments] = useState<Moment[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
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

      setLoading(true);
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
      }
    },
    [activeSpaceId, cursor.year, cursor.month]
  );

  useEffect(() => {
    fetchMonthMoments();
  }, [fetchMonthMoments]);

  const momentsByDay = useMemo(() => {
    const map: Record<string, Moment[]> = {};
    for (const m of moments) {
      const d = new Date(m.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      if (!map[key]) map[key] = [];
      map[key].push(m);
    }
    return map;
  }, [moments]);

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

  const selectedMoments = selectedDayKey ? momentsByDay[selectedDayKey] ?? [] : [];

  const shiftMonth = (delta: number) => {
    setSelectedDayKey(null);
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Calendario</Text>
        <TouchableOpacity onPress={() => fetchMonthMoments(true)}>
          <Ionicons name="refresh" size={20} color={theme.colors.textMuted} />
        </TouchableOpacity>
      </View>

      <View style={styles.selectorWrap}>
        <SpaceSelector spaces={spaces} activeSpaceId={activeSpaceId} onSelect={setActiveSpaceId} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.monthBar}>
          <TouchableOpacity style={styles.navBtn} onPress={() => shiftMonth(-1)}>
            <Ionicons name="chevron-back" size={20} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={styles.monthLabel}>
            {MONTHS[cursor.month]} {cursor.year}
          </Text>
          <TouchableOpacity style={styles.navBtn} onPress={() => shiftMonth(1)}>
            <Ionicons name="chevron-forward" size={20} color={theme.colors.text} />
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
                <Skeleton width="100%" height={42} borderRadius={10} />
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
              const isSelected = selectedDayKey === cell.key;

              return (
                <TouchableOpacity
                  key={cell.key}
                  style={[styles.dayCell, isSelected && styles.dayCellSelected]}
                  onPress={() => setSelectedDayKey(cell.key)}
                  activeOpacity={0.8}
                >
                  {cover ? (
                    <>
                      <Image source={{ uri: cover.image_url }} style={styles.dayThumb} />
                      <View style={styles.dayOverlay}>
                        <Text style={styles.dayNumLight}>{cell.day}</Text>
                        {list.length > 1 && (
                          <View style={styles.countBadge}>
                            <Text style={styles.countBadgeText}>{list.length}</Text>
                          </View>
                        )}
                      </View>
                    </>
                  ) : (
                    <Text style={styles.dayNum}>{cell.day}</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {selectedDayKey && (
          <View style={styles.detailSection}>
            <Text style={styles.detailTitle}>Momentos del {selectedDayKey}</Text>
            {selectedMoments.length === 0 ? (
              <Text style={styles.emptyDay}>No hubo momentos este día.</Text>
            ) : (
              selectedMoments.map((m) => (
                <View key={m.id} style={styles.momentCard}>
                  <View style={styles.momentHeader}>
                    <Text style={styles.authorName}>{m.author?.display_name ?? 'Miembro'}</Text>
                    <Text style={styles.momentTime}>
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>

                  <Image source={{ uri: m.image_url }} style={styles.momentPhoto} />

                  {m.note ? <Text style={styles.momentNote}>{m.note}</Text> : null}

                  {m.audio_url ? (
                    <VoicePlayerButton
                      uri={m.audio_url}
                      styles={styles}
                      iconColor={theme.colors.text}
                    />
                  ) : null}

                  {m.ai_status === 'done' && (m.ai_description || m.ai_transcript) ? (
                    <View style={styles.aiBox}>
                      <Text style={styles.aiLabel}>✨ Gemini Flash</Text>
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
                    <Text style={styles.aiPending}>
                      ⏳ En cola para análisis y transcripción por lotes...
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </View>
        )}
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
    selectorWrap: { marginBottom: 8 },
    scrollContent: { paddingHorizontal: 16, paddingBottom: 32 },
    monthBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginVertical: 10,
    },
    navBtn: {
      padding: 8,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.full,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    monthLabel: { color: theme.colors.text, fontSize: 17, fontFamily: theme.fonts.bold },
    weekRow: { flexDirection: 'row', marginBottom: 8 },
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
      borderRadius: 12,
    },
    dayCellSelected: {
      borderWidth: 2,
      borderColor: theme.colors.accent,
    },
    dayThumb: {
      width: '100%',
      height: '100%',
      borderRadius: 10,
    },
    dayOverlay: {
      position: 'absolute',
      top: 3,
      left: 3,
      right: 3,
      bottom: 3,
      borderRadius: 10,
      backgroundColor: theme.colors.overlaySoft,
      justifyContent: 'space-between',
      padding: 4,
    },
    dayNum: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.semibold },
    dayNumLight: { color: theme.colors.onPhoto, fontSize: 12, fontFamily: theme.fonts.extrabold },
    countBadge: {
      alignSelf: 'flex-end',
      backgroundColor: theme.colors.accent,
      borderRadius: 99,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    countBadgeText: { color: theme.colors.onAccent, fontSize: 10, fontFamily: theme.fonts.extrabold },
    detailSection: { marginTop: 20, gap: 12 },
    detailTitle: { color: theme.colors.text, fontSize: 18, fontFamily: theme.fonts.bold },
    emptyDay: { color: theme.colors.textMuted, fontSize: 14, fontFamily: theme.fonts.regular },
    momentCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: 14,
      gap: 10,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    momentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    authorName: { color: theme.colors.text, fontFamily: theme.fonts.bold, fontSize: 15 },
    momentTime: { color: theme.colors.textMuted, fontFamily: theme.fonts.medium, fontSize: 12 },
    momentPhoto: { width: '100%', aspectRatio: 4 / 5, borderRadius: theme.radius.md },
    momentNote: { color: theme.colors.text, fontFamily: theme.fonts.regular, fontSize: 15, lineHeight: 21 },
    audioBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      backgroundColor: theme.colors.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    audioBtnText: { color: theme.colors.text, fontSize: 13, fontFamily: theme.fonts.semibold },
    aiBox: {
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.md,
      padding: 12,
      gap: 6,
    },
    aiLabel: { color: theme.colors.secondary, fontSize: 12, fontFamily: theme.fonts.bold },
    aiText: { color: theme.colors.text, fontSize: 13, fontFamily: theme.fonts.regular, lineHeight: 19 },
    aiTranscript: { color: theme.colors.textMuted, fontSize: 13, fontFamily: theme.fonts.regular, fontStyle: 'italic' },
    tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
    tag: {
      backgroundColor: theme.colors.secondarySoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: theme.radius.full,
    },
    tagText: { color: theme.colors.secondary, fontSize: 11, fontFamily: theme.fonts.semibold },
    aiPending: { color: theme.colors.textMuted, fontSize: 12, fontFamily: theme.fonts.regular },
  });
