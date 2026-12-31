-- ============================================================
-- Migración 001: Retos semanales creados por miembros del grupo
-- Ejecuta este script en Supabase -> SQL Editor -> New query
-- ============================================================

alter table public.space_challenges
  alter column challenge_id drop not null;

alter table public.space_challenges
  add column if not exists title text,
  add column if not exists description text,
  add column if not exists emoji text default '🎯',
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

-- Migrar retos existentes que apuntaban al catálogo general
update public.space_challenges sc
set
  title = coalesce(sc.title, c.title),
  description = coalesce(sc.description, c.description),
  emoji = coalesce(sc.emoji, c.emoji)
from public.challenges c
where sc.challenge_id = c.id
  and sc.title is null;

-- RPC para que cualquier miembro del espacio cree o cambie el reto de esta semana
create or replace function public.create_space_challenge(
  p_space_id uuid,
  p_title text,
  p_description text default '',
  p_emoji text default '🎯'
)
returns public.space_challenges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_week_start date := date_trunc('week', now())::date;
  v_result public.space_challenges;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  if not public.is_space_member(p_space_id) then
    raise exception 'No perteneces a este espacio';
  end if;

  if trim(coalesce(p_title, '')) = '' then
    raise exception 'Escribe un título para el reto';
  end if;

  insert into public.space_challenges (
    space_id,
    week_start,
    title,
    description,
    emoji,
    created_by
  )
  values (
    p_space_id,
    v_week_start,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    coalesce(nullif(trim(p_emoji), ''), '🎯'),
    auth.uid()
  )
  on conflict (space_id, week_start)
  do update set
    title = excluded.title,
    description = excluded.description,
    emoji = excluded.emoji,
    created_by = excluded.created_by,
    challenge_id = null
  returning * into v_result;

  return v_result;
end;
$$;

-- Actualizar create_space para que no asigne un reto aleatorio al crear el espacio
create or replace function public.create_space(p_name text, p_max_members smallint default 4)
returns public.spaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space public.spaces;
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;

  loop
    v_code := public.generate_invite_code();
    exit when not exists (select 1 from public.spaces where invite_code = v_code);
  end loop;

  insert into public.spaces (name, invite_code, max_members, created_by)
  values (trim(p_name), v_code, least(greatest(p_max_members, 2), 4), auth.uid())
  returning * into v_space;

  insert into public.space_members (space_id, user_id, role)
  values (v_space.id, auth.uid(), 'owner');

  return v_space;
end;
$$;
