import { GoogleGenAI } from '@google/genai';
import { config } from '../config.js';
import { getSupabaseAdmin } from '../lib/supabase.js';

interface MomentRow {
  id: string;
  image_url: string;
  audio_url: string | null;
  note: string | null;
}

interface AiAnalysisResult {
  description: string;
  transcript: string | null;
  tags: string[];
}

async function fetchAsBase64(url: string, fallbackMime: string): Promise<{ data: string; mimeType: string }> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`No se pudo descargar el archivo (${res.status}): ${url}`);
  }
  const contentType = res.headers.get('content-type')?.split(';')[0] ?? fallbackMime;
  const buffer = Buffer.from(await res.arrayBuffer());
  return {
    data: buffer.toString('base64'),
    mimeType: contentType,
  };
}

let isBatchRunning = false;

export async function processMomentsBatch(): Promise<{
  processed: number;
  failed: number;
  skipped?: boolean;
}> {
  if (isBatchRunning) {
    return { processed: 0, failed: 0, skipped: true };
  }

  if (!config.geminiApiKey) {
    console.warn('[ai-batch] GEMINI_API_KEY no configurada; se omite el lote.');
    return { processed: 0, failed: 0, skipped: true };
  }

  isBatchRunning = true;
  let processed = 0;
  let failed = 0;

  try {
    const supabase = getSupabaseAdmin();
    const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

    const { data: pendingMoments, error } = await supabase
      .from('moments')
      .select('id, image_url, audio_url, note')
      .eq('ai_status', 'pending')
      .order('created_at', { ascending: true })
      .limit(config.aiBatchSize);

    if (error) {
      throw error;
    }

    if (!pendingMoments || pendingMoments.length === 0) {
      return { processed: 0, failed: 0 };
    }

    const ids = pendingMoments.map((m) => m.id);
    await supabase.from('moments').update({ ai_status: 'processing' }).in('id', ids);

    for (const moment of pendingMoments as MomentRow[]) {
      try {
        const parts: Array<
          | { text: string }
          | { inlineData: { mimeType: string; data: string } }
        > = [];

        const image = await fetchAsBase64(moment.image_url, 'image/jpeg');
        parts.push({ inlineData: image });

        if (moment.audio_url) {
          const audio = await fetchAsBase64(moment.audio_url, 'audio/mp4');
          parts.push({ inlineData: audio });
        }

        parts.push({
          text: [
            'Analiza este recuerdo compartido en la app Mira.',
            moment.note ? `Nota del usuario: "${moment.note}"` : '',
            'Responde SOLO con JSON válido en español con esta forma exacta:',
            '{"description": "descripción cálida y breve de la foto en 1 frase", "transcript": "transcripción fiel de la nota de voz o null si no hay audio", "tags": ["etiqueta1", "etiqueta2", "etiqueta3"]}',
          ]
            .filter(Boolean)
            .join('\n'),
        });

        const response = await ai.models.generateContent({
          model: config.geminiModel,
          contents: [{ role: 'user', parts }],
          config: {
            responseMimeType: 'application/json',
          },
        });

        const rawText = response.text ?? '{}';
        const parsed = JSON.parse(rawText) as Partial<AiAnalysisResult>;

        await supabase
          .from('moments')
          .update({
            ai_status: 'done',
            ai_description: parsed.description ?? null,
            ai_transcript: moment.audio_url ? (parsed.transcript ?? null) : null,
            ai_tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 5) : [],
            ai_processed_at: new Date().toISOString(),
          })
          .eq('id', moment.id);

        processed += 1;
      } catch (itemError) {
        console.error(`[ai-batch] Error procesando momento ${moment.id}:`, itemError);
        await supabase
          .from('moments')
          .update({ ai_status: 'failed' })
          .eq('id', moment.id);
        failed += 1;
      }
    }

    return { processed, failed };
  } finally {
    isBatchRunning = false;
  }
}

export async function ensureWeeklyChallenges(): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const now = new Date();
    const day = now.getUTCDay();
    const diffToMonday = (day + 6) % 7;
    const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diffToMonday));
    const weekStart = monday.toISOString().slice(0, 10);

    const [{ data: spaces }, { data: challenges }, { data: existing }] = await Promise.all([
      supabase.from('spaces').select('id'),
      supabase.from('challenges').select('id'),
      supabase.from('space_challenges').select('space_id').eq('week_start', weekStart),
    ]);

    if (!spaces?.length || !challenges?.length) return;

    const assignedSet = new Set((existing ?? []).map((e) => e.space_id));
    const inserts = spaces
      .filter((s) => !assignedSet.has(s.id))
      .map((s) => {
        const pick = challenges[Math.floor(Math.random() * challenges.length)];
        return {
          space_id: s.id,
          challenge_id: pick.id,
          week_start: weekStart,
        };
      });

    if (inserts.length > 0) {
      await supabase.from('space_challenges').insert(inserts);
      console.log(`[challenges] Asignados ${inserts.length} retos para la semana ${weekStart}`);
    }
  } catch (err) {
    console.error('[challenges] Error asignando retos semanales:', err);
  }
}
