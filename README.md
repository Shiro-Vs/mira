# Mira

App móvil íntima para compartir momentos cotidianos con tu pareja, mejores amigos o familia en **espacios privados de 2 a 4 personas**.

## Arquitectura

- **App móvil (`mobile/`)**: React Native + Expo + Expo Router + TypeScript
- **Base de datos y Auth (`supabase/`)**: Supabase (PostgreSQL + Auth + Row Level Security)
- **Medios**: Cloudinary (subida firmada desde el backend)
- **Backend e IA (`backend/`)**: Node.js + Express + TypeScript desplegable en **Render**, con procesamiento por lotes usando **Gemini Flash** (análisis de imagen + transcripción de notas de voz) y envío de **Expo Push Notifications**.

## Funcionalidades del MVP

1. **Inicio rápido con cámara**: la app abre directo en la cámara con selector rápido de espacio.
2. **Notas opcionales y notas de voz**: agrega texto corto o audio al momento.
3. **Espacios de 2 a 4 personas**: crea espacios y comparte un código de invitación de 6 caracteres.
4. **Vista de calendario**: explora recuerdos por día y por espacio, incluyendo transcripciones y etiquetas generadas por IA.
5. **Retos semanales**: reto activo por espacio con progreso del grupo (ej. `3/4`).
6. **Toques (nudges)**: botón de recordatorio rápido con enfriamiento anti-spam que abre la cámara al tocar la notificación.

## Configuración rápida

### 1. Supabase
1. Crea un proyecto en [Supabase](https://supabase.com).
2. Ve a **SQL Editor** y ejecuta el archivo [`supabase/schema.sql`](./supabase/schema.sql).
3. Copia tu `Project URL`, `anon key` y `service_role key`.

### 2. Backend (Render / local)
```bash
cd backend
cp .env.example .env
# Completa las variables de Supabase, Cloudinary y Gemini
npm install
npm run dev
```

### 3. App móvil (Expo)
```bash
cd mobile
cp .env.example .env
# Completa EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY y EXPO_PUBLIC_BACKEND_URL
npm install
npx expo start
```
