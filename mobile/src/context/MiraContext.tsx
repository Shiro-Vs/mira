import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { registerAndSavePushToken } from '../lib/notifications';
import { triggerNudgePush, warmUpBackend } from '../lib/api';
import type { ChallengeDurationType, Profile, Space, SpaceChallenge } from '../types/mira';

interface MiraContextValue {
  session: Session | null;
  profile: Profile | null;
  spaces: Space[];
  activeSpace: Space | null;
  activeSpaceId: string | null;
  activeChallenge: SpaceChallenge | null;
  loading: boolean;
  spacesLoading: boolean;
  momentsVersion: number;
  notifyMomentCreated: () => void;
  setActiveSpaceId: (spaceId: string) => void;
  refreshSpaces: () => Promise<void>;
  refreshActiveChallenge: (spaceId?: string) => Promise<void>;
  createSpace: (name: string, maxMembers?: number, color?: string, icon?: string) => Promise<Space>;
  updateSpaceAppearance: (spaceId: string, color: string, icon: string) => Promise<void>;
  updateProfile: (updates: { display_name?: string; avatar_url?: string | null }) => Promise<void>;
  joinSpaceByCode: (code: string) => Promise<Space>;
  createSpaceChallenge: (
    spaceId: string,
    title: string,
    description?: string,
    emoji?: string,
    durationType?: ChallengeDurationType
  ) => Promise<void>;
  sendNudge: (spaceId: string, message?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const MiraContext = createContext<MiraContextValue | undefined>(undefined);

function getWeekStartIso(): string {
  const now = new Date();
  const day = now.getUTCDay();
  const diffToMonday = (day + 6) % 7;
  const monday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diffToMonday)
  );
  return monday.toISOString().slice(0, 10);
}

export function MiraProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [activeSpaceId, setActiveSpaceIdState] = useState<string | null>(null);
  const [challengesBySpaceId, setChallengesBySpaceId] = useState<
    Record<string, SpaceChallenge | null>
  >({});
  const [loading, setLoading] = useState(true);
  const [spacesLoading, setSpacesLoading] = useState(false);
  const [momentsVersion, setMomentsVersion] = useState(0);

  const notifyMomentCreated = useCallback(() => {
    setMomentsVersion((v) => v + 1);
  }, []);

  const loadProfile = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url, expo_push_token')
      .eq('id', userId)
      .single();

    if (data) {
      setProfile(data as Profile);
    }
  }, []);

  const loadAllChallengesForSpaces = useCallback(async (spaceIds: string[]) => {
    if (!isSupabaseConfigured || spaceIds.length === 0) {
      setChallengesBySpaceId({});
      return;
    }

    let { data: rows, error } = await supabase
      .from('space_challenges')
      .select(
        `
        id, space_id, week_start, title, description, emoji, duration_type, ends_at, is_active, created_at,
        creator:profiles!space_challenges_created_by_fkey ( display_name ),
        challenge:challenges ( id, title, description, emoji )
      `
      )
      .in('space_id', spaceIds)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    // Fallback si aún no se ejecutó migración 003
    if (error && /is_active|duration_type|ends_at|column/i.test(error.message)) {
      const weekStart = getWeekStartIso();
      const retry = await supabase
        .from('space_challenges')
        .select(
          `
          id, space_id, week_start, title, description, emoji, created_at,
          creator:profiles!space_challenges_created_by_fkey ( display_name ),
          challenge:challenges ( id, title, description, emoji )
        `
        )
        .in('space_id', spaceIds)
        .eq('week_start', weekStart);
      rows = retry.data as typeof rows;
    }

    const nowMs = Date.now();
    const validRows = (rows ?? []).filter((r) => {
      const endsAt = (r as { ends_at?: string | null }).ends_at;
      return !endsAt || new Date(endsAt).getTime() > nowMs;
    });

    const scIds = validRows.map((r) => r.id as string);
    const completedMap: Record<string, Set<string>> = {};

    if (scIds.length > 0) {
      const { data: momentsRows } = await supabase
        .from('moments')
        .select('space_challenge_id, author_id')
        .in('space_challenge_id', scIds);

      for (const m of momentsRows ?? []) {
        const scId = m.space_challenge_id as string;
        if (!completedMap[scId]) completedMap[scId] = new Set();
        completedMap[scId].add(m.author_id as string);
      }
    }

    const nextMap: Record<string, SpaceChallenge | null> = {};
    for (const id of spaceIds) nextMap[id] = null;

    for (const sc of validRows) {
      const sid = sc.space_id as string;
      if (nextMap[sid]) continue; // nos quedamos con el más reciente activo
      const fallback = Array.isArray(sc.challenge) ? sc.challenge[0] : sc.challenge;
      const resolvedTitle = (sc.title as string | null) ?? fallback?.title;
      if (!resolvedTitle) continue;
      const creator = Array.isArray(sc.creator) ? sc.creator[0] : sc.creator;
      const duration = ((sc as { duration_type?: string | null }).duration_type ?? 'weekly') as ChallengeDurationType;

      nextMap[sid] = {
        id: sc.id as string,
        space_id: sid,
        week_start: sc.week_start as string,
        duration_type: duration,
        ends_at: (sc as { ends_at?: string | null }).ends_at ?? null,
        createdByName: (creator as { display_name?: string } | null)?.display_name ?? null,
        challenge: {
          id: fallback?.id,
          title: resolvedTitle,
          description: (sc.description as string | null) ?? fallback?.description ?? '',
          emoji: (sc.emoji as string | null) ?? fallback?.emoji ?? '🎯',
        },
        completedByUserIds: Array.from(completedMap[sc.id as string] ?? []),
      };
    }

    setChallengesBySpaceId(nextMap);
  }, []);

  const refreshSpaces = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setSpaces([]);
      setChallengesBySpaceId({});
      return;
    }

    setSpacesLoading(true);
    try {
      let { data: spacesRows, error } = await supabase
        .from('spaces')
        .select(
          `
          id, name, invite_code, max_members, color, icon, created_by, created_at,
          space_members (
            space_id, user_id, role, muted, joined_at,
            profile:profiles ( id, display_name, avatar_url, expo_push_token )
          )
        `
        )
        .order('created_at', { ascending: false });

      if (error && /color|icon|column/i.test(error.message)) {
        const retry = await supabase
          .from('spaces')
          .select(
            `
            id, name, invite_code, max_members, created_by, created_at,
            space_members (
              space_id, user_id, role, muted, joined_at,
              profile:profiles ( id, display_name, avatar_url, expo_push_token )
            )
          `
          )
          .order('created_at', { ascending: false });
        spacesRows = retry.data as typeof spacesRows;
        error = retry.error;
      }

      if (error) {
        console.warn('[spaces] Error cargando espacios:', error.message);
        return;
      }

      const formatted: Space[] = (spacesRows ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        invite_code: row.invite_code,
        max_members: row.max_members,
        color: (row as { color?: string | null }).color ?? 'coral',
        icon: (row as { icon?: string | null }).icon ?? 'heart',
        created_by: row.created_by,
        created_at: row.created_at,
        members: (row.space_members ?? []).map((m) => ({
          space_id: m.space_id,
          user_id: m.user_id,
          role: m.role as 'owner' | 'member',
          muted: m.muted,
          joined_at: m.joined_at,
          profile: Array.isArray(m.profile) ? m.profile[0] : (m.profile as Profile | undefined),
        })),
      }));

      setSpaces(formatted);
      setActiveSpaceIdState((prev) => {
        if (prev && formatted.some((s) => s.id === prev)) return prev;
        return formatted[0]?.id ?? null;
      });

      // Pre-cargar retos de todos los espacios en 1 sola consulta para cambio instantáneo (0ms)
      await loadAllChallengesForSpaces(formatted.map((s) => s.id));
    } finally {
      setSpacesLoading(false);
    }
  }, [loadAllChallengesForSpaces]);

  const refreshActiveChallenge = useCallback(
    async (targetSpaceId?: string) => {
      const spaceId = targetSpaceId ?? activeSpaceId;
      if (!spaceId || !isSupabaseConfigured) return;
      await loadAllChallengesForSpaces([spaceId]);
    },
    [activeSpaceId, loadAllChallengesForSpaces]
  );

  useEffect(() => {
    warmUpBackend();
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session?.user) {
      loadProfile(session.user.id);
      refreshSpaces();
      registerAndSavePushToken(session.user.id).catch(() => {});
    } else {
      setProfile(null);
      setSpaces([]);
      setActiveSpaceIdState(null);
      setChallengesBySpaceId({});
    }
  }, [session?.user?.id, loadProfile, refreshSpaces]);

  const setActiveSpaceId = useCallback((spaceId: string) => {
    setActiveSpaceIdState(spaceId);
  }, []);

  const createSpace = useCallback(
    async (name: string, maxMembers = 4, color = 'coral', icon = 'heart'): Promise<Space> => {
      let { data, error } = await supabase.rpc('create_space', {
        p_name: name,
        p_max_members: maxMembers,
        p_color: color,
        p_icon: icon,
      });

      // Fallback si la migración 002 aún no se ejecutó en Supabase
      if (error && /create_space|could not find|schema cache/i.test(error.message)) {
        const retry = await supabase.rpc('create_space', {
          p_name: name,
          p_max_members: maxMembers,
        });
        data = retry.data;
        error = retry.error;
      }

      if (error) throw new Error(error.message);
      await refreshSpaces();
      setActiveSpaceIdState(data.id);
      return { ...data, color: data.color ?? color, icon: data.icon ?? icon, members: [] } as Space;
    },
    [refreshSpaces]
  );

  const updateSpaceAppearance = useCallback(
    async (spaceId: string, color: string, icon: string) => {
      // Actualización optimista inmediata (0ms)
      setSpaces((prev) =>
        prev.map((s) => (s.id === spaceId ? { ...s, color, icon } : s))
      );
      const { error } = await supabase.rpc('update_space_appearance', {
        p_space_id: spaceId,
        p_color: color,
        p_icon: icon,
      });
      if (error) {
        await refreshSpaces();
        throw new Error(error.message);
      }
    },
    [refreshSpaces]
  );

  const joinSpaceByCode = useCallback(
    async (code: string): Promise<Space> => {
      const { data, error } = await supabase.rpc('join_space_by_code', {
        p_code: code,
      });
      if (error) throw new Error(error.message);
      await refreshSpaces();
      setActiveSpaceIdState(data.id);
      return { ...data, members: [] } as Space;
    },
    [refreshSpaces]
  );

  const updateProfile = useCallback(
    async (updates: { display_name?: string; avatar_url?: string | null }) => {
      if (!session?.user) throw new Error('No autenticado');
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', session.user.id)
        .select('id, display_name, avatar_url, expo_push_token')
        .single();

      if (error) throw new Error(error.message);
      if (data) {
        setProfile(data as Profile);
        // Reflejar el nuevo nombre/avatar en la lista de miembros de tus grupos al instante
        setSpaces((prev) =>
          prev.map((sp) => ({
            ...sp,
            members: sp.members.map((m) =>
              m.user_id === session.user.id ? { ...m, profile: data as Profile } : m
            ),
          }))
        );
      }
    },
    [session?.user]
  );

  const createSpaceChallenge = useCallback(
    async (
      spaceId: string,
      title: string,
      description = '',
      emoji = '🎯',
      durationType: ChallengeDurationType = 'weekly'
    ) => {
      let { error } = await supabase.rpc('create_space_challenge', {
        p_space_id: spaceId,
        p_title: title,
        p_description: description,
        p_emoji: emoji,
        p_duration_type: durationType,
      });

      if (error && /create_space_challenge|could not find|schema cache/i.test(error.message)) {
        const retry = await supabase.rpc('create_space_challenge', {
          p_space_id: spaceId,
          p_title: title,
          p_description: description,
          p_emoji: emoji,
        });
        error = retry.error;
      }

      if (error) throw new Error(error.message);

      await loadAllChallengesForSpaces(spaces.map((s) => s.id));

      const targetSpace = spaces.find((s) => s.id === spaceId);
      await triggerNudgePush({
        spaceId,
        spaceName: targetSpace?.name ?? 'Mira',
        message: `Nuevo reto: ${emoji} ${title}`,
      });
    },
    [loadAllChallengesForSpaces, spaces]
  );

  const sendNudge = useCallback(
    async (spaceId: string, message = 'Te dio un toque 👋 ¿Qué estás haciendo?') => {
      const { error } = await supabase.rpc('send_nudge', {
        p_space_id: spaceId,
        p_message: message,
      });
      if (error) throw new Error(error.message);

      const targetSpace = spaces.find((s) => s.id === spaceId);
      await triggerNudgePush({
        spaceId,
        spaceName: targetSpace?.name ?? 'Mira',
        message,
      });
    },
    [spaces]
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const activeSpace = spaces.find((s) => s.id === activeSpaceId) ?? null;
  const activeChallenge = activeSpaceId ? (challengesBySpaceId[activeSpaceId] ?? null) : null;

  return (
    <MiraContext.Provider
      value={{
        session,
        profile,
        spaces,
        activeSpace,
        activeSpaceId,
        activeChallenge,
        loading,
        spacesLoading,
        momentsVersion,
        notifyMomentCreated,
        setActiveSpaceId,
        refreshSpaces,
        refreshActiveChallenge,
        createSpace,
        updateSpaceAppearance,
        updateProfile,
        joinSpaceByCode,
        createSpaceChallenge,
        sendNudge,
        signOut,
      }}
    >
      {children}
    </MiraContext.Provider>
  );
}

export function useMira() {
  const ctx = useContext(MiraContext);
  if (!ctx) throw new Error('useMira debe usarse dentro de MiraProvider');
  return ctx;
}
