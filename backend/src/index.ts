import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import { config } from './config.js';
import { createSignedUploadParams } from './lib/cloudinary.js';
import { notifySpaceMembers } from './lib/push.js';
import { getSupabaseAdmin, requireAuth, type AuthenticatedRequest } from './lib/supabase.js';
import { ensureWeeklyChallenges, processMomentsBatch } from './services/geminiBatch.js';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'mira-backend', timestamp: new Date().toISOString() });
});

// Firma segura para subir foto o audio directo desde Expo a Cloudinary
app.post('/api/uploads/sign', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const resourceType = req.body?.resourceType === 'video' ? 'video' : 'image';
    const folder = resourceType === 'video' ? 'mira/audio' : 'mira/photos';
    const signed = createSignedUploadParams(folder, resourceType);
    res.json(signed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error generando firma de Cloudinary';
    res.status(500).json({ error: message });
  }
});

// Notifica a los demás miembros del espacio cuando se sube un momento
app.post('/api/notifications/moment', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { spaceId, spaceName, note } = req.body ?? {};
    if (!spaceId || !req.user) {
      res.status(400).json({ error: 'spaceId es requerido' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', req.user.id)
      .single();

    const senderName = profile?.display_name ?? 'Alguien';
    const title = spaceName ? `Nuevo Mira en ${spaceName}` : `Nuevo Mira de ${senderName}`;
    const body = note
      ? `${senderName}: ${String(note).slice(0, 90)}`
      : `${senderName} compartió un momento 📸`;

    const result = await notifySpaceMembers({
      spaceId,
      excludeUserId: req.user.id,
      title,
      body,
      data: { action: 'open_calendar', spaceId },
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('[notify/moment]', err);
    res.status(500).json({ error: 'No se pudo enviar la notificación' });
  }
});

// Notifica a los demás miembros del espacio cuando alguien manda un "Toque" (nudge)
app.post('/api/notifications/nudge', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { spaceId, spaceName, message } = req.body ?? {};
    if (!spaceId || !req.user) {
      res.status(400).json({ error: 'spaceId es requerido' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', req.user.id)
      .single();

    const senderName = profile?.display_name ?? 'Alguien';
    const title = spaceName ? `Toque en ${spaceName} 👋` : `${senderName} te dio un toque 👋`;
    const body = message ? `${senderName}: ${message}` : `${senderName} quiere ver qué estás haciendo 📸`;

    const result = await notifySpaceMembers({
      spaceId,
      excludeUserId: req.user.id,
      title,
      body,
      data: { action: 'open_camera', spaceId },
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('[notify/nudge]', err);
    res.status(500).json({ error: 'No se pudo enviar el toque' });
  }
});

// Disparo manual o externo del lote de Gemini Flash
app.post('/api/ai/process-batch', async (req, res) => {
  if (config.cronSecret && req.headers['x-cron-secret'] !== config.cronSecret) {
    res.status(401).json({ error: 'Secreto de cron inválido' });
    return;
  }

  try {
    const result = await processMomentsBatch();
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('[ai/process-batch]', err);
    res.status(500).json({ error: 'Error ejecutando el lote de IA' });
  }
});

// Cron automático para procesar momentos por lotes con Gemini Flash
cron.schedule(config.aiBatchCron, async () => {
  const result = await processMomentsBatch();
  if (result.processed > 0 || result.failed > 0) {
    console.log(`[ai-batch] Lote completado: ${result.processed} ok, ${result.failed} fallidos`);
  }
});

// Cron semanal (lunes 00:05 UTC) para asignar retos nuevos a todos los espacios
cron.schedule('5 0 * * 1', async () => {
  await ensureWeeklyChallenges();
});

app.listen(config.port, () => {
  console.log(`Mira backend escuchando en http://localhost:${config.port}`);
});
