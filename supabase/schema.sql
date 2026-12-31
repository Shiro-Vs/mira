-- ============================================================
-- MIRA - Esquema de base de datos para Supabase (PostgreSQL)
-- Espacios privados de 2 a 4 personas, momentos, retos y toques
-- ============================================================

create extension if not exists "pgcrypto";

-- 1. PERFILES (enlazados a auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  expo_push_token text,
  created_at timestamptz not null default now()
);

-- Crea perfil automáticamente al registrarse un usuario
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. ESPACIOS (de 2 a 4 personas)
create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique,
  max_members smallint not null default 4 check (max_members between 2 and 4),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 3. MIEMBROS DEL ESPACIO
create table if not exists public.space_members (
  space_id uuid not null references public.spaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

create index if not exists idx_space_members_user on public.space_members(user_id);

-- 4. BANCO DE RETOS SEMANALES
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  emoji text not null default '✨',
  created_at timestamptz not null default now()
);

-- 5. RETO ACTIVO POR ESPACIO Y SEMANA
create table if not exists public.space_challenges (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  week_start date not null,
  created_at timestamptz not null default now(),
  unique (space_id, week_start)
);

-- 6. MOMENTOS (foto + nota opcional + audio opcional + enriquecimiento IA)
create table if not exists public.moments (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  space_challenge_id uuid references public.space_challenges(id) on delete set null,
  image_url text not null,
  image_public_id text,
  audio_url text,
  audio_public_id text,
  note text,
  ai_status text not null default 'pending' check (ai_status in ('pending', 'processing', 'done', 'failed')),
  ai_description text,
  ai_transcript text,
  ai_tags text[] default '{}',
  ai_processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_moments_space_created on public.moments(space_id, created_at desc);
create index if not exists idx_moments_ai_status on public.moments(ai_status) where ai_status = 'pending';

-- 7. TOQUES (nudges / recordatorios rápidos con cooldown)
create table if not exists public.nudges (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default 'Te dio un toque 👋',
  created_at timestamptz not null default now()
);

create index if not exists idx_nudges_space_sender on public.nudges(space_id, sender_id, created_at desc);

-- ============================================================
-- FUNCIONES AUXILIARES Y RPCs
-- ============================================================

-- Verifica si el usuario actual pertenece a un espacio
create or replace function public.is_space_member(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.space_members
    where space_id = p_space_id
      and user_id = auth.uid()
  );
$$;

-- Genera un código de invitación de 6 caracteres
create or replace function public.generate_invite_code()
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  end loop;
  return result;
end;
$$;

-- Crear un nuevo espacio y añadir al creador como owner
create or replace function public.create_space(p_name text, p_max_members smallint default 4)
returns public.spaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space public.spaces;
  v_code text;
  v_challenge_id uuid;
  v_week_start date := date_trunc('week', now())::date;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  -- Generar código único
  loop
    v_code := public.generate_invite_code();
    exit when not exists (select 1 from public.spaces where invite_code = v_code);
  end loop;

  insert into public.spaces (name, invite_code, max_members, created_by)
  values (trim(p_name), v_code, least(greatest(p_max_members, 2), 4), auth.uid())
  returning * into v_space;

  insert into public.space_members (space_id, user_id, role)
  values (v_space.id, auth.uid(), 'owner');

  -- Asignar reto semanal inicial automáticamente si hay retos cargados
  select id into v_challenge_id from public.challenges order by random() limit 1;
  if v_challenge_id is not null then
    insert into public.space_challenges (space_id, challenge_id, week_start)
    values (v_space.id, v_challenge_id, v_week_start)
    on conflict do nothing;
  end if;

  return v_space;
end;
$$;

-- Unirse a un espacio por código (respetando el máximo de 4 personas)
create or replace function public.join_space_by_code(p_code text)
returns public.spaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space public.spaces;
  v_count int;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  select * into v_space
  from public.spaces
  where upper(invite_code) = upper(trim(p_code));

  if not found then
    raise exception 'Código de invitación no encontrado';
  end if;

  -- Si ya es miembro, devolver el espacio sin error
  if exists (
    select 1 from public.space_members
    where space_id = v_space.id and user_id = auth.uid()
  ) then
    return v_space;
  end if;

  select count(*) into v_count
  from public.space_members
  where space_id = v_space.id;

  if v_count >= v_space.max_members then
    raise exception 'Este espacio ya alcanzó el máximo de % personas', v_space.max_members;
  end if;

  insert into public.space_members (space_id, user_id, role)
  values (v_space.id, auth.uid(), 'member');

  return v_space;
end;
$$;

-- Registrar un toque con cooldown de 60 minutos por usuario y espacio
create or replace function public.send_nudge(p_space_id uuid, p_message text default 'Te dio un toque 👋')
returns public.nudges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last timestamptz;
  v_nudge public.nudges;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  if not public.is_space_member(p_space_id) then
    raise exception 'No perteneces a este espacio';
  end if;

  select created_at into v_last
  from public.nudges
  where space_id = p_space_id
    and sender_id = auth.uid()
  order by created_at desc
  limit 1;

  if v_last is not null and v_last > now() - interval '60 minutes' then
    raise exception 'Espera un poco antes de enviar otro toque en este espacio';
  end if;

  insert into public.nudges (space_id, sender_id, message)
  values (p_space_id, auth.uid(), coalesce(nullif(trim(p_message), ''), 'Te dio un toque 👋'))
  returning * into v_nudge;

  return v_nudge;
end;
$$;

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

alter table public.profiles enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.challenges enable row level security;
alter table public.space_challenges enable row level security;
alter table public.moments enable row level security;
alter table public.nudges enable row level security;

-- Profiles: ver perfiles propios y de compañeros de espacio
create policy "profiles_select_self_or_shared_space" on public.profiles
  for select using (
    id = auth.uid()
    or exists (
      select 1
      from public.space_members sm1
      join public.space_members sm2 on sm1.space_id = sm2.space_id
      where sm1.user_id = auth.uid() and sm2.user_id = profiles.id
    )
  );

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid());

-- Spaces: solo miembros pueden ver sus espacios
create policy "spaces_select_member" on public.spaces
  for select using (public.is_space_member(id));

-- Space members: solo miembros del espacio ven la lista de miembros
create policy "space_members_select_member" on public.space_members
  for select using (public.is_space_member(space_id));

create policy "space_members_update_self" on public.space_members
  for update using (user_id = auth.uid());

create policy "space_members_delete_self" on public.space_members
  for delete using (user_id = auth.uid());

-- Challenges: lectura pública para usuarios autenticados
create policy "challenges_select_authenticated" on public.challenges
  for select using (auth.uid() is not null);

-- Space challenges: lectura para miembros del espacio
create policy "space_challenges_select_member" on public.space_challenges
  for select using (public.is_space_member(space_id));

-- Moments: solo miembros leen y suben momentos en su espacio
create policy "moments_select_member" on public.moments
  for select using (public.is_space_member(space_id));

create policy "moments_insert_member" on public.moments
  for insert with check (
    public.is_space_member(space_id) and author_id = auth.uid()
  );

create policy "moments_delete_author" on public.moments
  for delete using (author_id = auth.uid());

-- Nudges: solo miembros leen toques de su espacio
create policy "nudges_select_member" on public.nudges
  for select using (public.is_space_member(space_id));

-- ============================================================
-- DATOS INICIALES: BANCO DE RETOS SEMANALES
-- ============================================================

insert into public.challenges (title, description, emoji) values
  ('Atardecer de la semana', 'Captura el cielo o la luz más bonita que veas esta semana.', '🌅'),
  ('Tu bebida de hoy', 'Café, té, agua o algo especial: muestra qué estás tomando.', '☕'),
  ('Un rincón favorito', 'Toma una foto de un lugar donde te sientas en paz.', '🌿'),
  ('Algo que te hizo sonreír', 'Un detalle pequeño del día que te sacó una sonrisa.', '😊'),
  ('Tu comida del día', 'Comparte lo que cocinaste o pediste hoy.', '🍽️'),
  ('Vista desde tu ventana', '¿Cómo se ve el día desde donde estás ahora?', '🪟'),
  ('Objeto con historia', 'Muestra algo cercano a ti y cuenta en una nota de voz por qué importa.', '🎙️'),
  ('Modo nocturno', 'Una foto de cómo cierras el día antes de dormir.', '🌙')
on conflict do nothing;
