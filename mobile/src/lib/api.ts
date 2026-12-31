import { supabase } from './supabase';

const BACKEND_URL = (process.env.EXPO_PUBLIC_BACKEND_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export function warmUpBackend(): void {
  fetch(`${BACKEND_URL}/health`).catch(() => {});
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

interface SignedUploadResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  resourceType: 'image' | 'video';
  uploadUrl: string;
}

async function uriToDataUri(localUri: string, fallbackMime: string): Promise<string> {
  const response = await fetch(localUri);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('No se pudo leer el archivo local'));
        return;
      }
      // Si viene con application/octet-stream, reemplazar por el mime correcto
      const fixed = result.startsWith('data:application/octet-stream')
        ? result.replace('data:application/octet-stream', `data:${fallbackMime}`)
        : result;
      resolve(fixed);
    };
    reader.onerror = () => reject(new Error('Error leyendo el archivo local'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadMediaToCloudinary(
  localUri: string,
  resourceType: 'image' | 'video' = 'image',
  base64Data?: string | null
): Promise<{ url: string; publicId: string }> {
  const headers = await getAuthHeaders();

  const signRes = await fetch(`${BACKEND_URL}/api/uploads/sign`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ resourceType }),
  });

  if (!signRes.ok) {
    let detail = '';
    try {
      const errJson = (await signRes.json()) as { error?: string };
      detail = errJson.error ? `: ${errJson.error}` : '';
    } catch {
      // ignore non-json error
    }
    const msg = `Backend (${signRes.status})${detail || ': intenta de nuevo en unos segundos'}`;
    console.error('[upload/sign]', msg);
    throw new Error(msg);
  }

  const signed = (await signRes.json()) as SignedUploadResponse;
  const fallbackMime = resourceType === 'video' ? 'audio/m4a' : 'image/jpeg';

  let dataUri: string;
  if (base64Data) {
    dataUri = `data:${fallbackMime};base64,${base64Data}`;
  } else {
    dataUri = await uriToDataUri(localUri, fallbackMime);
  }

  const uploadRes = await fetch(signed.uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      file: dataUri,
      api_key: signed.apiKey,
      timestamp: signed.timestamp,
      signature: signed.signature,
      folder: signed.folder,
    }),
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    console.error('[upload/cloudinary]', uploadRes.status, errText);
    throw new Error(`Error subiendo a Cloudinary (${uploadRes.status}): ${errText.slice(0, 120)}`);
  }

  const uploaded = (await uploadRes.json()) as { secure_url: string; public_id: string };
  return {
    url: uploaded.secure_url,
    publicId: uploaded.public_id,
  };
}

export async function triggerMomentPush(params: {
  spaceId: string;
  spaceName: string;
  note?: string;
}): Promise<void> {
  try {
    const headers = await getAuthHeaders();
    await fetch(`${BACKEND_URL}/api/notifications/moment`, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
  } catch (err) {
    console.warn('[push] No se pudo notificar el momento:', err);
  }
}

export async function triggerNudgePush(params: {
  spaceId: string;
  spaceName: string;
  message: string;
}): Promise<void> {
  try {
    const headers = await getAuthHeaders();
    await fetch(`${BACKEND_URL}/api/notifications/nudge`, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
  } catch (err) {
    console.warn('[push] No se pudo notificar el toque:', err);
  }
}
