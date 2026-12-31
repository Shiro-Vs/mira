-- ============================================================
-- Migración 003: Retos Semanales, Mensuales o Indefinidos
-- Ejecuta este script en Supabase -> SQL Editor -> New query
-- ============================================================

alter table public.space_challenges
  add column if not exists duration_type text not null default 'weekly'
    check (duration_type in ('weekly', 'monthly', 'indefinite')),
  add column if not exists ends_at timestamptz,
  add column if not exists is_active boolean not null default true;

-- Quitar restricción única por semana para permitir retos mensuales/indefinidos o cambiar reto cuando quieran
alter table public.space_challenges
  drop constraint if exists space_challenges_space_id_week_start_key;

create index if not exists idx_space_challenges_active
  on public.space_challenges(space_id)
  where is_active = true;

-- Eliminar versión anterior de 4 parámetros para evitar ambigüedad
drop function if exists public.create_space_challenge(uuid, text, text, text);

-- Crear/reemplazar el reto activo del grupo (semanal, mensual o indefinido)
create or replace function public.create_space_challenge(
  p_space_id uuid,
  p_title text,
  p_description text default '',
  p_emoji text default '🎯',
  p_duration_type text default 'weekly'
)
returns public.space_challenges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_week_start date := date_trunc('week', now())::date;
  v_duration text := case
    when p_duration_type in ('weekly', 'monthly', 'indefinite') then p_duration_type
    else 'weekly'
  end;
  v_ends_at timestamptz := case
    when p_duration_type = 'weekly' then now() + interval '7 days'
    when p_duration_type = 'monthly' then now() + interval '30 days'
    else null
  end;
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

  -- Desactivar el reto activo anterior del espacio
  update public.space_challenges
  set is_active = false
  where space_id = p_space_id and is_active = true;

  insert into public.space_challenges (
    space_id,
    week_start,
    title,
    description,
    emoji,
    duration_type,
    ends_at,
    is_active,
    created_by
  )
  values (
    p_space_id,
    v_week_start,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    coalesce(nullif(trim(p_emoji), ''), '🎯'),
    v_duration,
    v_ends_at,
    true,
    auth.uid()
  )
  returning * into v_result;

  return v_result;
end;
$$;
