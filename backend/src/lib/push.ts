import { getSupabaseAdmin } from './supabase.js';

interface ExpoPushMessage {
  to: string;
  sound?: 'default';
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function notifySpaceMembers(params: {
  spaceId: string;
  excludeUserId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<{ sent: number }> {
  const supabase = getSupabaseAdmin();

  const { data: members, error } = await supabase
    .from('space_members')
    .select('user_id, muted, profiles:user_id(expo_push_token)')
    .eq('space_id', params.spaceId)
    .neq('user_id', params.excludeUserId)
    .eq('muted', false);

  if (error) {
    console.error('[push] Error consultando miembros:', error);
    return { sent: 0 };
  }

  const messages: ExpoPushMessage[] = [];

  for (const row of members ?? []) {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const token = (profile as { expo_push_token?: string | null } | null)?.expo_push_token;
    if (token && token.startsWith('ExponentPushToken')) {
      messages.push({
        to: token,
        sound: 'default',
        title: params.title,
        body: params.body,
        data: {
          spaceId: params.spaceId,
          ...params.data,
        },
      });
    }
  }

  if (messages.length === 0) {
    return { sent: 0 };
  }

  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(messages),
  });

  if (!response.ok) {
    const text = await response.text();
    console.error('[push] Expo Push API error:', text);
    return { sent: 0 };
  }

  return { sent: messages.length };
}
