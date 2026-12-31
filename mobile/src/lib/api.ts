import { supabase } from './supabase';

const BACKEND_URL = (process.env.EXPO_PUBLIC_BACKEND_URL ?? 'http://localhost:4000').replace(/\/$/, '');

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

export async function uploadMediaToCloudinary(
  localUri: string,
  resourceType: 'image' | 'video' = 'image'
): Promise<{ url: string; publicId: string }> {
  const headers = await getAuthHeaders();

  const signRes = await fetch(`${BACKEND_URL}/api/uploads/sign`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ resourceType }),
  });

  if (!signRes.ok) {
    throw new Error('No se pudo obtener firma de subida del backend');
  }

  const signed = (await signRes.json()) as SignedUploadResponse;
  const formData = new FormData();

  const filename = resourceType === 'video' ? `voice-${Date.now()}.m4a` : `mira-${Date.now()}.jpg`;
  const mimeType = resourceType === 'video' ? 'audio/m4a' : 'image/jpeg';

  formData.append('file', {
    uri: localUri,
    name: filename,
    type: mimeType,
  } as unknown as Blob);
  formData.append('api_key', signed.apiKey);
  formData.append('timestamp', String(signed.timestamp));
  formData.append('signature', signed.signature);
  formData.append('folder', signed.folder);

  const uploadRes = await fetch(signed.uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!uploadRes.ok) {
    throw new Error('Error subiendo el archivo a Cloudinary');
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
